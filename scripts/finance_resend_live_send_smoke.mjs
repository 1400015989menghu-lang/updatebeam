import fs from "node:fs/promises";
import path from "node:path";
import { spawnSync } from "node:child_process";

import { PrismaClient } from "@prisma/client";
import { chromium } from "playwright";
import { Webhook } from "svix";

const appUrl = process.env.APP_URL || "http://127.0.0.1:3062";
const workspaceSlug = process.env.WORKSPACE_SLUG || "workspace-g7jb7rtn";
const operatorEmail =
  process.env.OPERATOR_EMAIL || "1400015989menghu@gmail.com";
const operatorPassword =
  process.env.OPERATOR_PASSWORD || "LocalReview123!";
const recipientEmail =
  process.env.FINANCE_RESEND_TEST_EMAIL || operatorEmail;
const resetDemoData = process.env.FINANCE_BACKEND_RESET_DEMO !== "0";
const demoDatabaseUrl =
  process.env.FINANCE_BACKEND_DATABASE_URL ||
  process.env.DATABASE_URL ||
  "file:/tmp/openclaw-finance-resend-live.db";
const resendWebhookSecret = process.env.RESEND_WEBHOOK_SECRET || "";
const outputDir =
  process.env.OUTPUT_DIR ||
  path.resolve(process.cwd(), "output/finance-resend-live-send-smoke");

process.env.DATABASE_URL = demoDatabaseUrl;

let prisma = new PrismaClient();

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function sqlitePathFromUrl(databaseUrl) {
  if (!databaseUrl.startsWith("file:")) {
    return null;
  }

  return databaseUrl.slice("file:".length);
}

async function ensureBootstrapDatabase() {
  const targetPath = sqlitePathFromUrl(demoDatabaseUrl);

  if (!targetPath) {
    return;
  }

  try {
    await fs.access(targetPath);
    return;
  } catch {
    // fall through
  }

  const sourcePath = path.join(process.cwd(), "prisma", "dev.db");
  await fs.mkdir(path.dirname(targetPath), { recursive: true });
  await fs.copyFile(sourcePath, targetPath);
}

function runNodeScript(scriptName, envOverrides = {}) {
  const result = spawnSync(
    process.execPath,
    [path.join(process.cwd(), "scripts", scriptName)],
    {
      cwd: process.cwd(),
      env: {
        ...process.env,
        DATABASE_URL: demoDatabaseUrl,
        WORKSPACE_SLUG: workspaceSlug,
        ...envOverrides,
      },
      encoding: "utf8",
    },
  );

  if (result.status !== 0) {
    throw new Error(
      `Failed to run ${scriptName}.\nSTDOUT:\n${result.stdout || ""}\nSTDERR:\n${result.stderr || ""}`.trim(),
    );
  }

  return result.stdout.trim();
}

async function writeJson(fileName, payload) {
  await fs.mkdir(outputDir, { recursive: true });
  await fs.writeFile(
    path.join(outputDir, fileName),
    `${JSON.stringify(payload, null, 2)}\n`,
    "utf8",
  );
}

async function lookupScenarioState() {
  const workspace = await prisma.workspace.findUnique({
    where: { slug: workspaceSlug },
    select: { id: true, slug: true },
  });
  assert(workspace, `Workspace not found: ${workspaceSlug}`);

  const document = await prisma.financeDocument.findFirst({
    where: {
      workspaceId: workspace.id,
      sourceFileName: "scenario-a-high-risk-pending-customer.pdf",
      status: "PENDING_CUSTOMER_CONFIRMATION",
      header: {
        is: {
          businessConfirmationStatus: "CONFIRMED",
          syncDecision: "REQUIRES_ACCOUNTANT_OR_CUSTOMER_CONFIRMATION",
          resolvedSqlObjectType: "CUSTOMERINVOICE",
        },
      },
    },
    include: {
      header: {
        include: {
          partyContact: true,
        },
      },
      approvals: true,
    },
    orderBy: [{ updatedAt: "desc" }],
  });

  assert(
    document,
    "Missing scenario-a-high-risk-pending-customer.pdf in PENDING_CUSTOMER_CONFIRMATION state.",
  );
  assert(
    document.header?.partyContactId,
    "Expected scenario sales document to have party contact.",
  );

  return {
    workspaceId: workspace.id,
    workspaceSlug: workspace.slug,
    documentId: document.id,
    partyContactId: document.header.partyContactId,
  };
}

async function overrideCustomerEmail(partyContactId) {
  await prisma.financeContact.update({
    where: { id: partyContactId },
    data: {
      email: recipientEmail,
    },
  });
}

async function signIn(page) {
  await page.goto(
    `${appUrl}/login?callbackUrl=${encodeURIComponent(
      `/app/workspaces/${workspaceSlug}/finance`,
    )}`,
    { waitUntil: "networkidle" },
  );
  await page.getByLabel("Email").fill(operatorEmail);
  await page.getByLabel("Password").fill(operatorPassword);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL(new RegExp(`/app/workspaces/${workspaceSlug}/finance`), {
    timeout: 20_000,
  });
}

async function requestJson(requestContext, label, method, targetUrl, body) {
  const response = await requestContext.fetch(targetUrl, {
    method,
    headers: body ? { "content-type": "application/json" } : undefined,
    data: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  let json = null;

  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }

  return {
    label,
    ok: response.ok(),
    status: response.status(),
    url: targetUrl,
    json,
    text,
  };
}

function buildSignedResendWebhookRequest(body) {
  const payload = JSON.stringify(body);
  const msgId = `msg_${Date.now()}`;
  const timestamp = new Date();
  const signature = new Webhook(resendWebhookSecret).sign(
    msgId,
    timestamp,
    payload,
  );

  return {
    payload,
    headers: {
      "content-type": "application/json",
      "svix-id": msgId,
      "svix-timestamp": Math.floor(timestamp.getTime() / 1000).toString(),
      "svix-signature": signature,
    },
  };
}

async function requestSignedJson(requestContext, label, method, targetUrl, body) {
  const signed = buildSignedResendWebhookRequest(body);
  const response = await requestContext.fetch(targetUrl, {
    method,
    headers: signed.headers,
    data: signed.payload,
  });
  const text = await response.text();
  let json = null;

  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }

  return {
    label,
    ok: response.ok(),
    status: response.status(),
    url: targetUrl,
    json,
    text,
  };
}

async function assertDeliveryState(documentId, expectedStatus = "SENT", expectedEventType = "sent") {
  const approvalTask = await prisma.financeApprovalTask.findFirst({
    where: {
      documentId,
      approvalType: "CUSTOMER",
    },
    orderBy: [{ updatedAt: "desc" }],
    select: {
      id: true,
      customerEmail: true,
      sentCount: true,
      lastSentAt: true,
      lastDeliveryProvider: true,
      lastDeliveryMessageId: true,
      lastDeliveryStatus: true,
      lastDeliveryEventType: true,
      lastDeliveryError: true,
    },
  });

  assert(approvalTask, "Expected customer approval task after live send.");
  assert(
    approvalTask.customerEmail === recipientEmail,
    `Expected approval task customer email ${recipientEmail}, received ${approvalTask.customerEmail ?? "null"}.`,
  );
  assert(
    approvalTask.lastDeliveryProvider === "resend",
    `Expected lastDeliveryProvider resend, received ${approvalTask.lastDeliveryProvider ?? "null"}.`,
  );
  assert(
    approvalTask.lastDeliveryStatus === expectedStatus,
    `Expected lastDeliveryStatus ${expectedStatus}, received ${approvalTask.lastDeliveryStatus ?? "null"}.`,
  );
  assert(
    approvalTask.lastDeliveryEventType === expectedEventType,
    `Expected lastDeliveryEventType ${expectedEventType}, received ${approvalTask.lastDeliveryEventType ?? "null"}.`,
  );
  assert(
    typeof approvalTask.lastDeliveryMessageId === "string" &&
      approvalTask.lastDeliveryMessageId.length > 0,
    "Expected a non-empty Resend message id after live send.",
  );
  assert(
    typeof approvalTask.sentCount === "number" && approvalTask.sentCount >= 1,
    `Expected sentCount >= 1, received ${approvalTask.sentCount ?? "null"}.`,
  );
  assert(approvalTask.lastSentAt, "Expected lastSentAt to be set after live send.");
  assert(
    expectedStatus === "FAILED"
      ? Boolean(approvalTask.lastDeliveryError)
      : !approvalTask.lastDeliveryError,
    expectedStatus === "FAILED"
      ? "Expected a delivery error for FAILED status."
      : `Expected no delivery error after live send, received ${approvalTask.lastDeliveryError ?? "null"}.`,
  );

  return approvalTask;
}

async function main() {
  await ensureBootstrapDatabase();

  if (resetDemoData) {
    runNodeScript("prepare_finance_scenario_demo.mjs");
  }

  runNodeScript("set_finance_sql_mode.mjs", {
    FINANCE_SQL_MODE: "demo",
  });

  await prisma.$disconnect();
  prisma = new PrismaClient();

  const scenario = await lookupScenarioState();
  await overrideCustomerEmail(scenario.partyContactId);

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  const report = {
    ok: false,
    checkedAt: new Date().toISOString(),
    appUrl,
    workspaceSlug,
    recipientEmail,
    sqlMode: "demo",
    webhookSecretConfigured: Boolean(resendWebhookSecret),
    steps: [],
  };

  try {
    report.steps.push(
      await requestJson(context.request, "health", "GET", `${appUrl}/api/public/health`),
    );
    assert(report.steps.at(-1).ok, `Health check failed: ${report.steps.at(-1).text}`);

    await signIn(page);

    report.steps.push(
      await requestJson(
        context.request,
        "send-customer-confirmation-live",
        "POST",
        `${appUrl}/api/workspaces/${workspaceSlug}/finance/documents/${scenario.documentId}/send-customer-confirmation`,
      ),
    );
    assert(
      report.steps.at(-1).ok,
      `Live customer confirmation send failed: ${report.steps.at(-1).text}`,
    );
    assert(
      report.steps.at(-1).json?.ok === true,
      "Expected live customer confirmation send response ok=true.",
    );
    assert(
      report.steps.at(-1).json?.task?.customerEmail === recipientEmail,
      `Expected response customerEmail ${recipientEmail}, received ${report.steps.at(-1).json?.task?.customerEmail ?? "null"}.`,
    );
    assert(
      typeof report.steps.at(-1).json?.task?.confirmationUrl === "string" &&
        report.steps.at(-1).json.task.confirmationUrl.startsWith(appUrl),
      "Expected confirmationUrl to be on current app origin.",
    );

    const deliveryState = await assertDeliveryState(scenario.documentId);
    report.steps.push({
      label: "live-delivery-state",
      ok: true,
      json: deliveryState,
    });

    if (resendWebhookSecret) {
      report.steps.push(
        await requestSignedJson(
          context.request,
          "resend-customer-confirmation-delivered-webhook-live",
          "POST",
          `${appUrl}/api/public/finance/customer-confirmation-email-events/resend`,
          {
            type: "email.delivered",
            created_at: new Date().toISOString(),
            data: {
              email_id: deliveryState.lastDeliveryMessageId,
              created_at: new Date().toISOString(),
            },
          },
        ),
      );
      assert(
        report.steps.at(-1).ok && report.steps.at(-1).json?.matched === true,
        `Expected live resend delivery webhook to match a customer confirmation task, received ${report.steps.at(-1).text}`,
      );

      const deliveredState = await assertDeliveryState(
        scenario.documentId,
        "DELIVERED",
        "email.delivered",
      );
      report.steps.push({
        label: "live-delivery-delivered-state",
        ok: true,
        json: deliveredState,
      });
    }

    report.ok = true;
    await writeJson("report.json", report);
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await browser.close();
  }
}

main()
  .catch(async (error) => {
    const payload = {
      ok: false,
      checkedAt: new Date().toISOString(),
      appUrl,
      workspaceSlug,
      recipientEmail,
      error: error instanceof Error ? error.message : String(error),
    };
    await writeJson("report.json", payload);
    console.error(JSON.stringify(payload, null, 2));
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
