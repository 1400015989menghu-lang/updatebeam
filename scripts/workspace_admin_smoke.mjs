import fs from "node:fs/promises";
import path from "node:path";

import { chromium } from "playwright";

const appUrl = process.env.APP_URL || "http://127.0.0.1:3052";
const operatorEmail = process.env.OPERATOR_EMAIL || "operator@example.com";
const operatorPassword = process.env.OPERATOR_PASSWORD || "pass123";
const teammateEmail = process.env.TEST_MEMBER_EMAIL || "teammate@example.com";
const inviteeEmail = process.env.TEST_INVITEE_EMAIL || "invited.operator@example.com";
const outputDir =
  process.env.OUTPUT_DIR || path.resolve(process.cwd(), "output/playwright/workspace-admin-smoke");
const workspaceName = process.env.TEST_WORKSPACE_NAME || "Operator QA Team";
const renamedWorkspaceName =
  process.env.TEST_RENAMED_WORKSPACE_NAME || "Operator QA Team Renamed";
const onboardingEmail =
  process.env.TEST_ONBOARDING_EMAIL || "future-operator@example.com";

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function slugifyWorkspaceName(value) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

async function ensureHeading(page, text) {
  const heading = page.getByRole("heading", { name: new RegExp(text, "i") }).first();
  await heading.waitFor({ state: "visible" });
}

await fs.mkdir(outputDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext();
await context.grantPermissions(["clipboard-read", "clipboard-write"], {
  origin: new URL(appUrl).origin,
});
const page = await context.newPage();

let createdWorkspaceSlug = slugifyWorkspaceName(workspaceName);
let originalWorkspaceSlug = "";

try {
  await page.goto(`${appUrl}/app`, { waitUntil: "networkidle" });
  await page.waitForURL(/\/login\?/);
  await ensureHeading(page, "sign in");
  await page.screenshot({
    path: path.join(outputDir, "01-login.png"),
    fullPage: true,
  });

  await page.getByLabel("Email").fill(operatorEmail);
  await page.getByLabel("Password").fill(operatorPassword);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL(/\/app\/workspaces\/[^/]+$/);
  originalWorkspaceSlug = page.url().split("/").pop() || "";
  assert(originalWorkspaceSlug, "Expected a default workspace slug after sign in.");

  await ensureHeading(page, "internal operating workspace");
  await page.goto(`${appUrl}/app/workspaces`, { waitUntil: "networkidle" });
  await ensureHeading(page, "all signed-in workspaces");
  await page.screenshot({
    path: path.join(outputDir, "02-workspace-directory.png"),
    fullPage: true,
  });

  await page.getByLabel("Workspace name").fill(workspaceName);
  await page.getByRole("button", { name: /^create workspace$/i }).click();
  await page.waitForURL(/\/app\/workspaces\/[^/]+$/);
  createdWorkspaceSlug = page.url().split("/").pop() || createdWorkspaceSlug;
  await ensureHeading(page, "internal operating workspace");

  await page.goto(`${appUrl}/app/workspaces`, { waitUntil: "networkidle" });
  const originalWorkspaceCard = page.locator("article").filter({
    hasText: originalWorkspaceSlug,
  }).first();
  await originalWorkspaceCard.getByRole("button", { name: /make default/i }).click();
  await page.waitForURL(new RegExp(`/app/workspaces/${originalWorkspaceSlug}$`));

  await page.goto(
    `${appUrl}/app/workspaces/${createdWorkspaceSlug}/members`,
    { waitUntil: "networkidle" },
  );
  await ensureHeading(page, `members in ${workspaceName}`);

  await page.getByLabel("Operator email").nth(1).fill(onboardingEmail);
  await page.getByLabel("Planned role").selectOption("ADMIN");
  await page.getByRole("button", { name: /copy onboarding instructions/i }).click();
  await page.getByText("Onboarding instructions copied.").waitFor();
  const clipboardText = await page.evaluate(() => navigator.clipboard.readText());
  assert(
    clipboardText.includes(onboardingEmail) &&
      clipboardText.includes(`/app/workspaces/${createdWorkspaceSlug}/members`),
    "Expected onboarding instructions to include the candidate email and workspace members path.",
  );

  await page.screenshot({
    path: path.join(outputDir, "03-members.png"),
    fullPage: true,
  });

  await page.getByLabel("Invite email").fill(inviteeEmail);
  await page.getByRole("button", { name: /create invite/i }).click();
  await page.getByText("Workspace invite created.").waitFor();
  const inviteRow = page.locator("article").filter({
    hasText: inviteeEmail,
  }).first();
  await inviteRow.getByRole("button", { name: /copy invite link/i }).click();
  await page.getByText(new RegExp(`Invite link copied for ${inviteeEmail}`, "i")).waitFor();
  const originalInviteUrl = await page.evaluate(() => navigator.clipboard.readText());
  assert(
    originalInviteUrl.includes("/join/"),
    "Expected the workspace invite link to contain a join token path.",
  );
  await inviteRow.getByRole("button", { name: /refresh link/i }).click();
  await page.getByText(new RegExp(`Invite link refreshed for ${inviteeEmail}`, "i")).waitFor();
  const refreshedInviteRow = page.locator("article").filter({
    hasText: inviteeEmail,
  }).first();
  await refreshedInviteRow.getByRole("button", { name: /copy invite link/i }).click();
  const refreshedInviteUrl = await page.evaluate(() => navigator.clipboard.readText());
  assert(
    refreshedInviteUrl.includes("/join/") && refreshedInviteUrl !== originalInviteUrl,
    "Expected a refreshed workspace invite link to replace the original token.",
  );

  await page.goto(`${appUrl}/app/workspaces`, { waitUntil: "networkidle" });
  await page.getByText(/1 pending invite/i).first().waitFor();
  await page.goto(
    `${appUrl}/app/workspaces/${createdWorkspaceSlug}/members`,
    { waitUntil: "networkidle" },
  );

  const invitedContext = await browser.newContext();
  const invitedPage = await invitedContext.newPage();
  await invitedPage.goto(originalInviteUrl, { waitUntil: "networkidle" });
  await invitedPage.getByText(/Status/i).waitFor();
  await invitedPage.getByText(/revoked/i).first().waitFor();
  await invitedPage.goto(refreshedInviteUrl, { waitUntil: "networkidle" });
  await ensureHeading(invitedPage, "accept your workspace invitation");
  await invitedPage.screenshot({
    path: path.join(outputDir, "04-join-invite.png"),
    fullPage: true,
  });
  await invitedPage.getByRole("link", { name: /sign in to accept/i }).click();
  await invitedPage.waitForURL(/\/login\?/);
  await invitedPage.getByLabel("Email").fill(inviteeEmail);
  await invitedPage.getByLabel("Password").fill(operatorPassword);
  await invitedPage.getByRole("button", { name: /sign in/i }).click();
  await invitedPage.waitForURL(/\/join\/[^/]+$/);
  await invitedPage.getByRole("button", { name: /accept invite/i }).click();
  await invitedPage.getByText(new RegExp(`You have joined ${workspaceName}`, "i")).waitFor();
  await invitedPage.getByRole("button", { name: /make this my default workspace/i }).click();
  await invitedPage.waitForURL(new RegExp(`/app/workspaces/${createdWorkspaceSlug}$`));
  await invitedPage.goto(`${appUrl}/app`, { waitUntil: "networkidle" });
  await invitedPage.waitForURL(new RegExp(`/app/workspaces/${createdWorkspaceSlug}$`));
  await invitedContext.close();

  const addMemberForm = page.locator("form").filter({ hasText: "Operator email" }).first();
  await addMemberForm.getByLabel("Operator email").fill(teammateEmail);
  await addMemberForm.locator("select").first().selectOption("MEMBER");
  await addMemberForm.getByRole("button", { name: /add operator/i }).click();
  await page.getByText(teammateEmail, { exact: true }).waitFor();

  const teammateCard = page.locator("article").filter({
    hasText: teammateEmail,
  }).first();
  await teammateCard.locator("select").first().selectOption("ADMIN");
  await teammateCard.getByRole("button", { name: /save role/i }).click();
  await page.getByText("Workspace role updated.").waitFor();

  page.once("dialog", (dialog) => dialog.accept());
  await teammateCard.getByRole("button", { name: /remove member/i }).click();
  await page.getByText("Workspace member removed.").waitFor();
  await page.getByText(teammateEmail, { exact: true }).waitFor({ state: "hidden" });

  await ensureHeading(page, "signed-in operators across workspaces");
  const operatorDirectoryCard = page.locator("article").filter({
    hasText: teammateEmail,
  }).last();
  await operatorDirectoryCard.getByRole("button", { name: /add as admin/i }).click();
  await page.getByText("Operator added as workspace admin.").waitFor();
  await page.getByText(teammateEmail, { exact: true }).waitFor();

  const readdedTeammateCard = page.locator("article").filter({
    hasText: teammateEmail,
  }).first();
  page.once("dialog", (dialog) => dialog.accept());
  await readdedTeammateCard.getByRole("button", { name: /remove member/i }).click();
  await page.getByText("Workspace member removed.").waitFor();
  await page.getByText(teammateEmail, { exact: true }).waitFor({ state: "hidden" });

  const teammateDirectoryCard = page.locator("article").filter({
    hasText: teammateEmail,
  }).last();
  await teammateDirectoryCard.getByRole("link", { name: /open detail/i }).click();
  await page.waitForURL(new RegExp(`/app/operators/[^/]+\\?workspaceSlug=${createdWorkspaceSlug}$`));
  await page.getByText(teammateEmail).first().waitFor();
  await page.screenshot({
    path: path.join(outputDir, "05-operator-detail.png"),
    fullPage: true,
  });
  await page.getByLabel("Add to current workspace as").selectOption("ADMIN");
  await page.getByRole("button", { name: /add to current workspace/i }).click();
  await page.getByText(
    new RegExp(`was added to ${workspaceName} as admin`, "i"),
  ).waitFor();
  await page.getByRole("link", { name: /open members/i }).click();
  await page.waitForURL(new RegExp(`/app/workspaces/${createdWorkspaceSlug}/members$`));
  await page.getByText(teammateEmail, { exact: true }).waitFor();

  const detailAddedTeammateCard = page.locator("article").filter({
    hasText: teammateEmail,
  }).first();
  page.once("dialog", (dialog) => dialog.accept());
  await detailAddedTeammateCard.getByRole("button", { name: /remove member/i }).click();
  await page.getByText("Workspace member removed.").waitFor();
  await page.getByText(teammateEmail, { exact: true }).waitFor({ state: "hidden" });

  await page.goto(
    `${appUrl}/app/operators?workspaceSlug=${createdWorkspaceSlug}&q=${encodeURIComponent(teammateEmail)}`,
    { waitUntil: "networkidle" },
  );
  await ensureHeading(page, "signed-in operators across updatebeam");
  await page.screenshot({
    path: path.join(outputDir, "06-operators-context.png"),
    fullPage: true,
  });
  const directoryQuickAddCard = page.locator("article").filter({
    hasText: teammateEmail,
  }).first();
  await directoryQuickAddCard.getByRole("button", { name: /^add as member$/i }).click();
  await page.getByText(
    new RegExp(`${teammateEmail} was added to ${workspaceName} as member`, "i"),
  ).waitFor();
  await directoryQuickAddCard.getByRole("link", { name: /open detail/i }).click();
  await page.waitForURL(new RegExp(`/app/operators/[^/]+\\?workspaceSlug=${createdWorkspaceSlug}$`));
  await page.getByLabel("Current workspace role").selectOption("ADMIN");
  await page.getByRole("button", { name: /save current role/i }).click();
  await page.getByText(/current workspace role is now admin/i).waitFor();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: /remove from current workspace/i }).click();
  await page.getByText(/was removed from operator qa team/i).waitFor();

  await page.goto(
    `${appUrl}/app/workspaces/${createdWorkspaceSlug}/settings`,
    { waitUntil: "networkidle" },
  );
  await ensureHeading(page, "identity and naming");
  await page.screenshot({
    path: path.join(outputDir, "07-settings.png"),
    fullPage: true,
  });
  await page.getByLabel("Workspace name").fill(renamedWorkspaceName);
  await page.getByRole("button", { name: /save settings/i }).click();
  await page.getByText("Workspace settings saved.").waitFor();

  await page.goto(`${appUrl}/app/workspaces/${createdWorkspaceSlug}`, {
    waitUntil: "networkidle",
  });
  await ensureHeading(page, "internal operating workspace");

  await page.goto(`${appUrl}/app/operators`, {
    waitUntil: "networkidle",
  });
  await ensureHeading(page, "signed-in operators across updatebeam");
  await page.getByRole("link", { name: /open detail/i }).first().click();
  await page.waitForURL(/\/app\/operators\/[^/]+$/);

  await page.goto(`${appUrl}/app/workspaces/${createdWorkspaceSlug}/tracked-sources`, {
    waitUntil: "networkidle",
  });
  await ensureHeading(page, "tracked sources in this workspace");

  await page.goto(`${appUrl}/app/workspaces/${createdWorkspaceSlug}/source-requests`, {
    waitUntil: "networkidle",
  });
  await ensureHeading(page, "requested sources from the public site");

  await page.goto(`${appUrl}/app/workspaces/${createdWorkspaceSlug}/feedback`, {
    waitUntil: "networkidle",
  });
  await ensureHeading(page, "feedback and product signal inbox");

  await page.goto(`${appUrl}/internal/review-queue`, {
    waitUntil: "networkidle",
  });
  await ensureHeading(page, "review-only source operations");

  await page.screenshot({
    path: path.join(outputDir, "08-review-queue.png"),
    fullPage: true,
  });

  console.log(
    JSON.stringify(
      {
        ok: true,
        originalWorkspaceSlug,
        createdWorkspaceSlug,
        renamedWorkspaceName,
        outputDir,
      },
      null,
      2,
    ),
  );
} finally {
  await context.close();
  await browser.close();
}
