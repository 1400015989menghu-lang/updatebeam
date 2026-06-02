import fs from "node:fs/promises";
import path from "node:path";

import { chromium } from "playwright";

const appUrl =
  process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || "http://127.0.0.1:3000";
const configuredWorkspaceSlug = process.env.WORKSPACE_SLUG || "";
const operatorEmail =
  process.env.OPERATOR_EMAIL || "1400015989menghu@gmail.com";
const operatorPassword = process.env.OPERATOR_PASSWORD || "LocalReview123!";
const outputDir =
  process.env.OUTPUT_DIR ||
  path.resolve(process.cwd(), "output/playwright/finance-ui-runtime-smoke");

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function ensureVisible(locator, message) {
  await locator.waitFor({ state: "visible", timeout: 20_000 });
  assert(await locator.isVisible(), message);
}

async function writeJson(fileName, value) {
  await fs.mkdir(outputDir, { recursive: true });
  await fs.writeFile(
    path.join(outputDir, fileName),
    JSON.stringify(value, null, 2),
    "utf8",
  );
}

function appPath(pathname) {
  return `${appUrl}${pathname}`;
}

function extractWorkspaceSlug(url) {
  return new URL(url).pathname.match(/\/app\/workspaces\/([^/]+)/)?.[1] || null;
}

async function expectControl(page, selector, label) {
  const count = await page.locator(selector).count();
  assert(count > 0, `Expected ${label} control to exist.`);
}

async function capture(page, name) {
  await fs.mkdir(outputDir, { recursive: true });
  await page.screenshot({
    path: path.join(outputDir, `${name}.png`),
    fullPage: true,
  });
}

async function navigateAndCheck(page, pathname, checks, screenshotName) {
  await page.goto(appPath(pathname), { waitUntil: "networkidle" });

  const bodyText = await page.locator("body").innerText();
  assert(!bodyText.includes("Application error"), `Application error on ${pathname}`);
  assert(!bodyText.includes("This page could not be found"), `404 on ${pathname}`);
  assert(!/[\u4e00-\u9fff]/.test(bodyText), `Visible Chinese text on ${pathname}`);

  for (const check of checks) {
    if (check.role) {
      await ensureVisible(
        page.getByRole(check.role, { name: check.name }).first(),
        `Expected ${String(check.name)} on ${pathname}.`,
      );
    } else if (check.selector) {
      await expectControl(page, check.selector, check.label || check.selector);
    } else if (check.text) {
      await ensureVisible(
        page.getByText(check.text).first(),
        `Expected ${String(check.text)} on ${pathname}.`,
      );
    }
  }

  await capture(page, screenshotName);
}

await fs.mkdir(outputDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext();
const page = await context.newPage();

const failedRequests = [];
const ignoredRequests = [];
const consoleMessages = [];

page.on("requestfailed", (request) => {
  const failure = {
    url: request.url(),
    method: request.method(),
    failure: request.failure()?.errorText || "unknown",
  };

  if (
    failure.failure === "net::ERR_ABORTED" &&
    (failure.url.includes("_rsc=") ||
      failure.url.includes("/file") ||
      failure.url.includes("/_next/static/css/") ||
      failure.url.includes("/_next/static/chunks/"))
  ) {
    ignoredRequests.push(failure);
    return;
  }

  failedRequests.push(failure);
});

page.on("console", (message) => {
  consoleMessages.push({
    type: message.type(),
    text: message.text(),
  });
});

try {
  const callbackUrl = configuredWorkspaceSlug
    ? `/app/workspaces/${configuredWorkspaceSlug}/finance`
    : "/app";
  await page.goto(
    appPath(`/login?callbackUrl=${encodeURIComponent(callbackUrl)}`),
    { waitUntil: "networkidle" },
  );
  await ensureVisible(
    page.getByRole("heading", { name: /sign in to your workspace/i }),
    "Expected the sign-in page to render.",
  );
  await page.getByLabel("Email").fill(operatorEmail);
  await page.getByLabel("Password").fill(operatorPassword);
  await capture(page, "01-login");
  await Promise.all([
    page.waitForURL(/\/app(\/|$)/, { timeout: 20_000 }).catch(() => {}),
    page.getByRole("button", { name: /sign in/i }).click(),
  ]);
  await page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => {});

  if (!configuredWorkspaceSlug && page.url().match(/\/app\/?$/)) {
    await page.goto(appPath("/app/workspaces"), { waitUntil: "networkidle" });
    await page.getByRole("link", { name: /^Open$/i }).first().click();
    await page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => {});
  }

  const workspaceSlug = configuredWorkspaceSlug || extractWorkspaceSlug(page.url());
  assert(workspaceSlug, `Could not resolve workspace slug from ${page.url()}.`);

  const workspaceBase = `/app/workspaces/${workspaceSlug}`;
  const financeBase = `${workspaceBase}/finance`;

  await navigateAndCheck(
    page,
    workspaceBase,
    [
      { role: "link", name: "Finance" },
      { role: "link", name: "Tracked sources" },
      { role: "link", name: "Members" },
      { role: "link", name: "Settings" },
    ],
    "02-workspace-overview",
  );

  await navigateAndCheck(
    page,
    financeBase,
    [
      { role: "link", name: "Master data" },
      { role: "link", name: "Documents" },
      { role: "link", name: "Confirmation queue" },
      { role: "link", name: "Sync jobs" },
      { role: "link", name: "AI workbench" },
      { selector: 'input[type="file"]', label: "document upload file input" },
      { role: "link", name: /Open AI workbench/i },
    ],
    "03-finance-overview",
  );

  await navigateAndCheck(
    page,
    `${financeBase}/contacts`,
    [
      { role: "button", name: /Sync from SQL/i },
      { role: "link", name: "Stock items" },
      { role: "link", name: "Tax codes" },
      { role: "link", name: "Payment terms" },
      { selector: 'input[name="q"]', label: "master data search" },
      { selector: 'select[name="syncStatus"]', label: "master data sync status" },
    ],
    "04-master-data",
  );

  await navigateAndCheck(
    page,
    `${financeBase}/documents`,
    [
      { selector: 'input[name="q"]', label: "document search" },
      { selector: 'input[name="from"]', label: "document date from" },
      { selector: 'input[name="to"]', label: "document date to" },
      { role: "link", name: "Sales" },
      { role: "link", name: "Purchase" },
      { role: "link", name: "Pending confirmation / sync" },
    ],
    "05-documents",
  );

  const firstDocumentLink = page.getByRole("link", { name: /^Open$/i }).first();
  if ((await firstDocumentLink.count()) > 0) {
    await firstDocumentLink.click();
    await page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => {});
    await ensureVisible(
      page.getByText(/Target SQL object|SQL sync result|Document/i).first(),
      "Expected document detail to expose finance fields.",
    );
    await capture(page, "06-document-detail");
  }

  await navigateAndCheck(
    page,
    `${financeBase}/reviews`,
    [
      { selector: 'input[name="q"]', label: "review search" },
      { selector: 'select[name="documentType"]', label: "review document type" },
      { role: "link", name: /All pending/i },
      { role: "link", name: /High risk/i },
      { role: "link", name: /Email failed/i },
    ],
    "07-confirmation-queue",
  );

  await navigateAndCheck(
    page,
    `${financeBase}/sync-jobs`,
    [
      { selector: 'input[name="q"]', label: "sync job search" },
      { selector: 'select[name="status"]', label: "sync job status" },
      { selector: 'select[name="entity"]', label: "sync target object" },
      { role: "link", name: /Show failed only|Show all jobs/i },
    ],
    "08-sync-jobs",
  );

  await navigateAndCheck(
    page,
    `${financeBase}/ai`,
    [
      { text: /AI workbench|Finance AI/i },
      { selector: "textarea", label: "AI query textarea" },
      { role: "button", name: /Ask|Send/i },
    ],
    "09-ai-workbench",
  );

  await navigateAndCheck(
    page,
    `${workspaceBase}/settings`,
    [
      { selector: 'input[type="password"]', label: "SQL credential inputs" },
      { role: "button", name: /Save settings|Verify and save connection/i },
    ],
    "10-settings",
  );

  await navigateAndCheck(
    page,
    `${workspaceBase}/members`,
    [
      { selector: 'input[placeholder="new-operator@example.com"]', label: "invite email" },
      { role: "button", name: /Create invite/i },
    ],
    "11-members",
  );

  await navigateAndCheck(
    page,
    `${workspaceBase}/tracked-sources`,
    [
      { selector: 'input[name="slug"]', label: "tracked source slug filter" },
      { role: "button", name: /Apply filters/i },
      { role: "link", name: /Source request inbox/i },
    ],
    "12-tracked-sources",
  );

  await navigateAndCheck(
    page,
    `${workspaceBase}/source-requests`,
    [
      { selector: 'select[name="status"]', label: "source request status" },
      { role: "button", name: /Apply filter/i },
    ],
    "13-source-requests",
  );

  await navigateAndCheck(
    page,
    `${workspaceBase}/feedback`,
    [
      { selector: 'select[name="status"]', label: "feedback status" },
      { role: "button", name: /Apply filter/i },
    ],
    "14-feedback",
  );

  await navigateAndCheck(
    page,
    "/internal/review-queue",
    [
      { selector: 'select[name="status"]', label: "review queue status" },
      { selector: 'select[name="sourceSlug"]', label: "review queue source" },
      { role: "button", name: /Apply filters/i },
    ],
    "15-review-queue",
  );

  await navigateAndCheck(
    page,
    `/app/operators?workspaceSlug=${workspaceSlug}`,
    [
      { selector: 'input[name="q"]', label: "operator search" },
      { role: "button", name: /Filter/i },
    ],
    "16-operators",
  );

  await navigateAndCheck(
    page,
    "/app/workspaces",
    [
      { role: "link", name: /Operator directory/i },
      { selector: 'input[placeholder="Klang Valley Finance Ops"]', label: "create workspace name" },
    ],
    "17-workspaces",
  );

  await writeJson("console.json", consoleMessages);
  await writeJson("failed-requests.json", failedRequests);
  await writeJson("ignored-requests.json", ignoredRequests);
  console.log(
    JSON.stringify(
      {
        ok: true,
        workspaceSlug,
        appUrl,
        failedRequestCount: failedRequests.length,
        ignoredRequestCount: ignoredRequests.length,
        consoleMessageCount: consoleMessages.length,
      },
      null,
      2,
    ),
  );
} catch (error) {
  await writeJson("console.json", consoleMessages);
  await writeJson("failed-requests.json", failedRequests);
  await writeJson("ignored-requests.json", ignoredRequests);
  console.error(
    JSON.stringify(
      {
        ok: false,
        appUrl,
        pageUrl: page.url(),
        error: error instanceof Error ? error.message : String(error),
        failedRequests,
        ignoredRequests,
        consoleMessages,
      },
      null,
      2,
    ),
  );
  process.exitCode = 1;
} finally {
  await context.close();
  await browser.close();
}
