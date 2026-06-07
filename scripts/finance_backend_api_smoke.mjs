import fs from "node:fs/promises";
import path from "node:path";
import { spawnSync } from "node:child_process";

import { chromium } from "playwright";
import { PrismaClient } from "@prisma/client";
import { Webhook } from "svix";

const appUrl = process.env.APP_URL || "http://127.0.0.1:3052";
const workspaceSlug = process.env.WORKSPACE_SLUG || "workspace-g7jb7rtn";
const operatorEmail =
  process.env.OPERATOR_EMAIL || "1400015989menghu@gmail.com";
const operatorPassword =
  process.env.OPERATOR_PASSWORD || "LocalReview123!";
const outputDir =
  process.env.OUTPUT_DIR ||
  path.resolve(process.cwd(), "output/finance-backend-api-smoke");
const resetDemoData = process.env.FINANCE_BACKEND_RESET_DEMO !== "0";
const sqlMode = process.env.FINANCE_BACKEND_SQL_MODE || "demo";
const demoDatabaseUrl =
  process.env.FINANCE_BACKEND_DATABASE_URL ||
  process.env.DATABASE_URL ||
  "file:/tmp/openclaw-finance-ui-demo.db";
const resendWebhookSecret =
  process.env.RESEND_WEBHOOK_SECRET || "whsec_test_resend_customer_confirmation";

process.env.DATABASE_URL = demoDatabaseUrl;

let prisma = new PrismaClient();
let currentReport = null;

function sqlitePathFromUrl(databaseUrl) {
  if (!databaseUrl.startsWith("file:")) {
    return null;
  }

  return databaseUrl.slice("file:".length);
}

function escapePdfText(value) {
  return value.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function buildPdfBuffer(title) {
  const content = `BT /F1 14 Tf 36 96 Td (${escapePdfText(title)}) Tj ET`;
  const objects = [
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n",
    "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n",
    "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 320 160] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n",
    `4 0 obj << /Length ${Buffer.byteLength(content, "utf8")} >> stream\n${content}\nendstream endobj\n`,
    "5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n",
  ];

  let pdf = "%PDF-1.4\n";
  const offsets = [0];

  for (const object of objects) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += object;
  }

  const xrefOffset = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;

  for (let index = 1; index < offsets.length; index += 1) {
    pdf += `${String(offsets[index]).padStart(10, "0")} 00000 n \n`;
  }

  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, "utf8");
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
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

async function ensureRealModeDocumentCompatibility(documentIds) {
  const stamp = new Date().toISOString().replace(/[-:TZ.]/g, "").slice(0, 14);
  const supplier = await prisma.financeContact.findFirst({
    where: {
      workspace: { slug: workspaceSlug },
      code: "SUP-DEMO-001",
    },
  });
  const customer = await prisma.financeContact.findFirst({
    where: {
      workspace: { slug: workspaceSlug },
      code: "CUST-DEMO-001",
    },
  });

  assert(supplier, "Expected supplier demo contact SUP-DEMO-001.");
  assert(customer, "Expected customer demo contact CUST-DEMO-001.");

  await prisma.financeContact.update({
    where: { id: supplier.id },
    data: {
      sqlCode: "400-A0001",
      paymentTermCode: "30 Days",
      currencyCode: "----",
    },
  });

  await prisma.financeContact.update({
    where: { id: customer.id },
    data: {
      sqlCode: "300-G0002",
      paymentTermCode: "30 Days",
      currencyCode: "----",
    },
  });

  await prisma.financeDocumentHeader.updateMany({
    where: {
      documentId: documentIds.purchaseAwaitingBusinessId,
    },
    data: {
      docNo: `PI-REAL-${stamp}`,
      paymentTermCode: "30 Days",
      currencyCode: "----",
      taxCode: "TAX 10%",
    },
  });

  await prisma.financeDocumentHeader.updateMany({
    where: {
      documentId: documentIds.salesAwaitingAccountantId,
    },
    data: {
      docNo: `SI-REAL-${stamp}-A`,
      paymentTermCode: "30 Days",
      currencyCode: "----",
      taxCode: "TAX 10%",
    },
  });

  await prisma.financeDocumentHeader.updateMany({
    where: {
      documentId: documentIds.salesPendingCustomerId,
    },
    data: {
      docNo: `SI-REAL-${stamp}-B`,
      paymentTermCode: "30 Days",
      currencyCode: "----",
      taxCode: "TAX 10%",
    },
  });

  await prisma.financeDocumentLineItem.updateMany({
    where: {
      documentId: {
        in: [
          documentIds.salesAwaitingAccountantId,
          documentIds.salesPendingCustomerId,
          documentIds.purchaseAwaitingBusinessId,
        ],
      },
    },
    data: {
      accountCode: "500-200",
      taxCode: "TAX 10%",
      taxRateText: "10%",
    },
  });
}

async function lookupScenarioDocuments() {
  const workspace = await prisma.workspace.findUnique({
    where: { slug: workspaceSlug },
    select: { id: true },
  });

  assert(workspace, `Workspace not found: ${workspaceSlug}`);

  const contacts = await prisma.financeContact.findMany({
    where: {
      workspaceId: workspace.id,
      code: {
        in: ["SUP-DEMO-001", "CUST-DEMO-001"],
      },
    },
  });

  const salesAwaitingAccountant = await prisma.financeDocument.findFirst({
    where: {
      workspaceId: workspace.id,
      sourceFileName: "scenario-a-normal-sales-awaiting-accountant.pdf",
      status: "PENDING_INTERNAL_REVIEW",
      header: {
        is: {
          businessConfirmationStatus: "CONFIRMED",
          syncDecision: "REQUIRES_ACCOUNTANT_CONFIRMATION",
          riskLevel: "NORMAL",
          resolvedSqlObjectType: "CUSTOMERINVOICE",
        },
      },
    },
    include: {
      header: true,
      approvals: true,
    },
    orderBy: [{ updatedAt: "desc" }],
  });

  const salesPendingCustomer = await prisma.financeDocument.findFirst({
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
      header: true,
      approvals: true,
    },
    orderBy: [{ updatedAt: "desc" }],
  });

  const purchaseAwaitingBusiness = await prisma.financeDocument.findFirst({
    where: {
      workspaceId: workspace.id,
      sourceFileName: "scenario-c-purchase-awaiting-business-confirmation.pdf",
      status: "REQUIRES_BUSINESS_CONFIRMATION",
      header: {
        is: {
          businessConfirmationStatus: "PENDING",
          businessDirection: "UNKNOWN",
          counterpartyRole: "UNKNOWN",
          resolvedSqlObjectType: null,
          syncDecision: "REQUIRES_ACCOUNTANT_CONFIRMATION",
        },
      },
    },
    include: {
      header: true,
      approvals: true,
    },
    orderBy: [{ updatedAt: "desc" }],
  });

  const customerEmailFailed = await prisma.financeDocument.findFirst({
    where: {
      workspaceId: workspace.id,
      sourceFileName: "scenario-e-customer-email-failed.pdf",
      status: "PENDING_CUSTOMER_CONFIRMATION",
      header: {
        is: {
          businessConfirmationStatus: "CONFIRMED",
          syncDecision: "REQUIRES_ACCOUNTANT_OR_CUSTOMER_CONFIRMATION",
          resolvedSqlObjectType: "CUSTOMERINVOICE",
        },
      },
      approvals: {
        some: {
          approvalType: "CUSTOMER",
          status: "PENDING",
          lastDeliveryStatus: "FAILED",
        },
      },
    },
    include: {
      header: true,
      approvals: true,
    },
    orderBy: [{ updatedAt: "desc" }],
  });

  const byContactCode = new Map(
    contacts.map((contact) => [contact.code, contact]),
  );

  assert(
    salesAwaitingAccountant,
    "Missing scenario-a-normal-sales-awaiting-accountant.pdf",
  );
  assert(
    salesPendingCustomer,
    "Missing scenario-a-high-risk-pending-customer.pdf",
  );
  assert(
    purchaseAwaitingBusiness,
    "Missing scenario-c-purchase-awaiting-business-confirmation.pdf",
  );
  assert(
    customerEmailFailed,
    "Missing scenario-e-customer-email-failed.pdf",
  );
  assert(
    byContactCode.get("SUP-DEMO-001"),
    "Missing supplier contact SUP-DEMO-001.",
  );

  return {
    workspaceId: workspace.id,
    salesAwaitingAccountantId: salesAwaitingAccountant.id,
    salesPendingCustomerId: salesPendingCustomer.id,
    salesPendingCustomerToken:
      salesPendingCustomer.approvals.find(
        (approval) => approval.approvalType === "CUSTOMER",
      )?.customerToken || null,
    purchaseAwaitingBusinessId: purchaseAwaitingBusiness.id,
    customerEmailFailedId: customerEmailFailed.id,
    supplierContactId: byContactCode.get("SUP-DEMO-001").id,
  };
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

async function uploadPdf(requestContext, input) {
  const form = new FormData();
  form.set(
    "file",
    new File([buildPdfBuffer(input.fileName)], input.fileName, {
      type: "application/pdf",
    }),
  );
  form.set("documentType", input.documentType);

  const response = await requestContext.fetch(
    `${appUrl}/api/workspaces/${workspaceSlug}/finance/documents/upload`,
    {
      method: "POST",
      multipart: form,
    },
  );
  const text = await response.text();
  let json = null;

  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }

  return {
    label: input.label,
    ok: response.ok(),
    status: response.status(),
    url: `${appUrl}/api/workspaces/${workspaceSlug}/finance/documents/upload`,
    json,
    text,
  };
}

async function assertResolvedSqlObjectType(documentId, expectedValue, label) {
  const header = await prisma.financeDocumentHeader.findUnique({
    where: { documentId },
    select: { resolvedSqlObjectType: true },
  });

  assert(
    header?.resolvedSqlObjectType === expectedValue,
    `${label}: expected resolvedSqlObjectType ${expectedValue}, received ${header?.resolvedSqlObjectType ?? "null"}.`,
  );

  return {
    label,
    ok: true,
    status: 200,
    url: `prisma://financeDocumentHeader/${documentId}`,
    json: {
      resolvedSqlObjectType: header?.resolvedSqlObjectType ?? null,
    },
    text: JSON.stringify({
      resolvedSqlObjectType: header?.resolvedSqlObjectType ?? null,
    }),
  };
}

async function assertCustomerConfirmationDeliveryState(
  documentId,
  expected,
  label,
) {
  const approval = await prisma.financeApprovalTask.findFirst({
    where: {
      documentId,
      approvalType: "CUSTOMER",
    },
    orderBy: { updatedAt: "desc" },
    select: {
      customerEmail: true,
      sentCount: true,
      lastSentAt: true,
      lastDeliveryProvider: true,
      lastDeliveryMessageId: true,
      lastDeliveryStatus: true,
      lastDeliveryEventType: true,
      lastDeliveryError: true,
      customerToken: true,
    },
  });

  assert(approval, `${label}: expected customer approval task to exist.`);
  assert(
    approval.lastDeliveryStatus === expected.lastDeliveryStatus,
    `${label}: expected lastDeliveryStatus ${expected.lastDeliveryStatus}, received ${approval.lastDeliveryStatus ?? "null"}.`,
  );
  assert(
    approval.sentCount >= expected.minSentCount,
    `${label}: expected sentCount >= ${expected.minSentCount}, received ${approval.sentCount}.`,
  );

  if (expected.requireLastSentAt) {
    assert(approval.lastSentAt, `${label}: expected lastSentAt to be populated.`);
  }

  if (expected.eventType) {
    assert(
      approval.lastDeliveryEventType === expected.eventType,
      `${label}: expected lastDeliveryEventType ${expected.eventType}, received ${approval.lastDeliveryEventType ?? "null"}.`,
    );
  }

  return {
    label,
    ok: true,
    status: 200,
    url: `prisma://financeApprovalTask/${documentId}`,
    json: {
      customerEmail: approval.customerEmail,
      sentCount: approval.sentCount,
      lastSentAt: approval.lastSentAt?.toISOString() ?? null,
      lastDeliveryProvider: approval.lastDeliveryProvider ?? null,
      lastDeliveryMessageId: approval.lastDeliveryMessageId ?? null,
      lastDeliveryStatus: approval.lastDeliveryStatus ?? null,
      lastDeliveryEventType: approval.lastDeliveryEventType ?? null,
      lastDeliveryError: approval.lastDeliveryError ?? null,
      customerToken: approval.customerToken ?? null,
    },
    text: JSON.stringify({
      customerEmail: approval.customerEmail,
      sentCount: approval.sentCount,
      lastSentAt: approval.lastSentAt?.toISOString() ?? null,
      lastDeliveryProvider: approval.lastDeliveryProvider ?? null,
      lastDeliveryMessageId: approval.lastDeliveryMessageId ?? null,
      lastDeliveryStatus: approval.lastDeliveryStatus ?? null,
      lastDeliveryEventType: approval.lastDeliveryEventType ?? null,
      lastDeliveryError: approval.lastDeliveryError ?? null,
      customerToken: approval.customerToken ?? null,
    }),
  };
}

function assertSyncOutcome(step, label) {
  assert(step?.ok, `${label}: request failed with status ${step?.status}.`);
  assert(
    step?.json?.syncResult?.sqlDocNo,
    `${label}: expected syncResult.sqlDocNo in response.`,
  );
  assert(
    step?.json?.syncResult?.sqlDocKey,
    `${label}: expected syncResult.sqlDocKey in response.`,
  );
}

function assertSqlResult(step, label) {
  assert(step?.ok, `${label}: request failed with status ${step?.status}.`);
  assert(
    step?.json?.result?.documentStatus === "SYNCED",
    `${label}: expected documentStatus SYNCED, received ${step?.json?.result?.documentStatus ?? "null"}.`,
  );
  assert(
    typeof step?.json?.result?.sqlDocNo === "string" &&
      step.json.result.sqlDocNo.trim(),
    `${label}: expected sqlDocNo in sql-result response.`,
  );
  assert(
    step?.json?.result?.latestJob?.status === "SUCCEEDED",
    `${label}: expected latestJob.status SUCCEEDED, received ${step?.json?.result?.latestJob?.status ?? "null"}.`,
  );
  assert(
    step?.json?.result?.latestLog?.resultStatus === "SUCCEEDED",
    `${label}: expected latestLog.resultStatus SUCCEEDED, received ${step?.json?.result?.latestLog?.resultStatus ?? "null"}.`,
  );
  assert(
    step?.json?.result?.latestLog?.httpStatus === 200,
    `${label}: expected latestLog.httpStatus 200, received ${step?.json?.result?.latestLog?.httpStatus ?? "null"}.`,
  );
}

function assertMasterSyncRun(step, label) {
  assert(step?.ok, `${label}: request failed with status ${step?.status}.`);
  assert(
    step?.json?.run?.status === "SUCCEEDED",
    `${label}: expected run.status SUCCEEDED, received ${step?.json?.run?.status ?? "null"}.`,
  );
  assert(
    Number(step?.json?.run?.customerCount || 0) > 0,
    `${label}: expected customerCount > 0.`,
  );
  assert(
    Number(step?.json?.run?.supplierCount || 0) > 0,
    `${label}: expected supplierCount > 0.`,
  );
  assert(
    Number(step?.json?.run?.stockItemCount || 0) > 0,
    `${label}: expected stockItemCount > 0.`,
  );
  assert(
    Number(step?.json?.run?.taxCount || 0) > 0,
    `${label}: expected taxCount > 0.`,
  );
  assert(
    Number(step?.json?.run?.termsCount || 0) > 0,
    `${label}: expected termsCount > 0.`,
  );
}

function assertCustomerConfirmationTask(step, label) {
  assert(step?.ok, `${label}: request failed with status ${step?.status}.`);
  assert(
    typeof step?.json?.task?.approvalTaskId === "string" &&
      step.json.task.approvalTaskId,
    `${label}: expected approvalTaskId in task payload.`,
  );
  assert(
    typeof step?.json?.task?.customerToken === "string" &&
      step.json.task.customerToken,
    `${label}: expected customerToken in task payload.`,
  );
  assert(
    typeof step?.json?.task?.confirmationUrl === "string" &&
      step.json.task.confirmationUrl.includes("/finance/customer-confirm?token="),
    `${label}: expected confirmationUrl in task payload.`,
  );
  assert(
    step.json.task.confirmationUrl.startsWith(appUrl),
    `${label}: expected confirmationUrl to start with ${appUrl}, received ${step.json.task.confirmationUrl}.`,
  );
}

async function assertExtractedDocumentState(documentId, expected, label) {
  const document = await prisma.financeDocument.findUnique({
    where: { id: documentId },
    include: {
      header: true,
      extractions: {
        orderBy: { createdAt: "desc" },
        take: 1,
      },
      lineItems: {
        orderBy: { seq: "asc" },
      },
    },
  });

  assert(document, `${label}: expected uploaded document to exist.`);
  assert(
    document.status === expected.status,
    `${label}: expected status ${expected.status}, received ${document.status}.`,
  );
  assert(
    document.header?.resolvedSqlObjectType === expected.resolvedSqlObjectType,
    `${label}: expected resolvedSqlObjectType ${expected.resolvedSqlObjectType}, received ${document.header?.resolvedSqlObjectType ?? "null"}.`,
  );
  assert(
    document.header?.businessDirection === expected.businessDirection,
    `${label}: expected businessDirection ${expected.businessDirection}, received ${document.header?.businessDirection ?? "null"}.`,
  );
  assert(
    document.extractions[0]?.structuredJson,
    `${label}: expected structuredJson to be persisted.`,
  );
  assert(
    document.lineItems.length > 0,
    `${label}: expected extracted line items to be persisted.`,
  );

  return {
    label,
    ok: true,
    status: 200,
    url: `prisma://financeDocument/${documentId}`,
    json: {
      status: document.status,
      resolvedSqlObjectType: document.header?.resolvedSqlObjectType ?? null,
      businessDirection: document.header?.businessDirection ?? null,
      lineItemCount: document.lineItems.length,
      hasStructuredJson: Boolean(document.extractions[0]?.structuredJson),
    },
    text: JSON.stringify({
      status: document.status,
      resolvedSqlObjectType: document.header?.resolvedSqlObjectType ?? null,
      businessDirection: document.header?.businessDirection ?? null,
      lineItemCount: document.lineItems.length,
      hasStructuredJson: Boolean(document.extractions[0]?.structuredJson),
    }),
  };
}

async function getWorkspacePolicy() {
  const workspace = await prisma.workspace.findUnique({
    where: { slug: workspaceSlug },
    select: { id: true },
  });

  assert(workspace, `Workspace not found for policy lookup: ${workspaceSlug}`);

  const policy = await prisma.financeAutomationPolicy.findUnique({
    where: { workspaceId: workspace.id },
  });

  assert(policy, `Finance automation policy not found for ${workspaceSlug}.`);
  return policy;
}

function expectedHighRiskSyncDecision(policy) {
  if (!policy.highRiskRequiresConfirmation) {
    return "AUTO_SYNC";
  }

  if (policy.highRiskConfirmationMode === "ACCOUNTANT_ONLY") {
    return "REQUIRES_ACCOUNTANT_CONFIRMATION";
  }

  return "REQUIRES_ACCOUNTANT_OR_CUSTOMER_CONFIRMATION";
}

function assertDuplicateExtractOutcome(step, policy, label) {
  assert(step?.ok, `${label}: request failed with status ${step?.status}.`);
  assert(
    step?.json?.counterpartyMatch?.selectedContactId,
    `${label}: expected selectedContactId in counterpartyMatch.`,
  );
  assert(
    step?.json?.autoSyncResult === null,
    `${label}: expected duplicate extract to avoid auto-sync.`,
  );
  assert(
    step?.json?.riskAssessment?.riskLevel === "HIGH_RISK",
    `${label}: expected riskLevel HIGH_RISK, received ${step?.json?.riskAssessment?.riskLevel ?? "null"}.`,
  );

  const expectedDecision = expectedHighRiskSyncDecision(policy);
  assert(
    step?.json?.riskAssessment?.syncDecision === expectedDecision,
    `${label}: expected syncDecision ${expectedDecision}, received ${step?.json?.riskAssessment?.syncDecision ?? "null"}.`,
  );

  const reasons = Array.isArray(step?.json?.riskAssessment?.riskReasons)
    ? step.json.riskAssessment.riskReasons
    : [];
  const hasDuplicateReason = reasons.some(
    (reason) =>
      typeof reason === "string" &&
      reason.toLowerCase().includes("duplicate document"),
  );
  assert(
    hasDuplicateReason,
    `${label}: expected duplicate-risk reason in riskAssessment.riskReasons.`,
  );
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

async function main() {
  await fs.mkdir(outputDir, { recursive: true });
  await ensureBootstrapDatabase();

  if (resetDemoData) {
    runNodeScript("prepare_finance_scenario_demo.mjs");
  }

  if (sqlMode === "demo") {
    runNodeScript("set_finance_sql_mode.mjs", {
      FINANCE_SQL_MODE: "demo",
    });
  } else if (sqlMode === "real") {
    runNodeScript("set_finance_sql_mode.mjs", {
      FINANCE_SQL_MODE: "real",
    });
  } else {
    throw new Error("FINANCE_BACKEND_SQL_MODE must be demo or real.");
  }

  await prisma.$disconnect();
  prisma = new PrismaClient();

  const documentIds = await lookupScenarioDocuments();

  if (sqlMode === "real") {
    await ensureRealModeDocumentCompatibility(documentIds);
  }

  const workspacePolicy = await getWorkspacePolicy();

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  const report = {
    ok: false,
    appUrl,
    workspaceSlug,
    sqlMode,
    checkedAt: new Date().toISOString(),
    steps: [],
  };
  currentReport = report;

  try {
    await signIn(page);

    if (sqlMode === "demo") {
      report.steps.push(
        await requestJson(
          context.request,
          "master-sync",
          "POST",
          `${appUrl}/api/workspaces/${workspaceSlug}/finance/master-sync`,
        ),
      );
      assert(
        report.steps.at(-1).ok,
        `Master sync failed: ${report.steps.at(-1).text}`,
      );
      assertMasterSyncRun(report.steps.at(-1), "master-sync");
    }

    report.steps.push(
      await uploadPdf(context.request, {
        label: "upload-sales-document",
        fileName: "scenario-a-normal-sales-awaiting-accountant.pdf",
        documentType: "SALES_RECEIVABLE",
      }),
    );
    assert(
      report.steps.at(-1).ok,
      `Sales upload failed: ${report.steps.at(-1).text}`,
    );
    const uploadedSalesDocumentId = report.steps.at(-1).json?.document?.id;
    assert(uploadedSalesDocumentId, "Expected sales upload to return document id.");

    report.steps.push(
      await requestJson(
        context.request,
        "extract-sales-document",
        "POST",
        `${appUrl}/api/workspaces/${workspaceSlug}/finance/documents/${uploadedSalesDocumentId}/extract`,
      ),
    );
    assert(
      report.steps.at(-1).ok,
      `Sales extract failed: ${report.steps.at(-1).text}`,
    );
    assert(
      report.steps.at(-1).ok,
      `Sales extract failed: ${report.steps.at(-1).text}`,
    );
    assertDuplicateExtractOutcome(
      report.steps.at(-1),
      workspacePolicy,
      "extract-sales-document",
    );
    report.steps.push(
      await assertExtractedDocumentState(
        uploadedSalesDocumentId,
        {
          status: "PENDING_INTERNAL_REVIEW",
          resolvedSqlObjectType: "CUSTOMERINVOICE",
          businessDirection: "SALES_RECEIVABLE",
        },
        "extract-sales-document-state",
      ),
    );

    report.steps.push(
      await requestJson(
        context.request,
        "request-customer-confirmation-uploaded-sales",
        "POST",
        `${appUrl}/api/workspaces/${workspaceSlug}/finance/documents/${uploadedSalesDocumentId}/request-customer-confirmation`,
      ),
    );
    assertCustomerConfirmationTask(
      report.steps.at(-1),
      "request-customer-confirmation-uploaded-sales",
    );

    report.steps.push(
      await requestJson(
        context.request,
        "send-customer-confirmation-uploaded-sales",
        "POST",
        `${appUrl}/api/workspaces/${workspaceSlug}/finance/documents/${uploadedSalesDocumentId}/send-customer-confirmation`,
      ),
    );
    assert(
      report.steps.at(-1).ok,
      `Uploaded sales customer confirmation email send failed: ${report.steps.at(-1).text}`,
    );
    assert(
      typeof report.steps.at(-1).json?.task?.customerEmail === "string" &&
        report.steps.at(-1).json.task.customerEmail,
      "Expected successful customer confirmation send to return customerEmail.",
    );
    assert(
      typeof report.steps.at(-1).json?.task?.confirmationUrl === "string" &&
        report.steps.at(-1).json.task.confirmationUrl.startsWith(appUrl),
      "Expected successful customer confirmation send to return confirmationUrl on current app origin.",
    );
    report.steps.push(
      await assertCustomerConfirmationDeliveryState(
        uploadedSalesDocumentId,
        {
          lastDeliveryStatus: "SENT",
          minSentCount: 1,
          requireLastSentAt: true,
          eventType: "sent",
        },
        "send-customer-confirmation-uploaded-sales-state",
      ),
    );

    const uploadedSalesMessageId =
      report.steps.at(-1).json?.lastDeliveryMessageId ||
      report.steps.at(-1).json?.customerToken;
    assert(
      typeof uploadedSalesMessageId === "string" && uploadedSalesMessageId,
      "Expected successful customer confirmation send state to include lastDeliveryMessageId.",
    );

    report.steps.push(
      await requestSignedJson(
        context.request,
        "resend-customer-confirmation-delivered-webhook",
        "POST",
        `${appUrl}/api/public/finance/customer-confirmation-email-events/resend`,
        {
          type: "email.delivered",
          created_at: new Date().toISOString(),
          data: {
            email_id: uploadedSalesMessageId,
            created_at: new Date().toISOString(),
          },
        },
      ),
    );
    assert(
      report.steps.at(-1).ok && report.steps.at(-1).json?.matched === true,
      `Expected resend delivery webhook to match a customer confirmation task, received ${report.steps.at(-1).text}`,
    );

    report.steps.push(
      await assertCustomerConfirmationDeliveryState(
        uploadedSalesDocumentId,
        {
          lastDeliveryStatus: "DELIVERED",
          minSentCount: 1,
          requireLastSentAt: true,
          eventType: "email.delivered",
        },
        "resend-customer-confirmation-delivered-state",
      ),
    );

    report.steps.push(
      await uploadPdf(context.request, {
        label: "upload-purchase-document",
        fileName: "scenario-c-purchase-awaiting-business-confirmation.pdf",
        documentType: "PURCHASE_INVOICE",
      }),
    );
    assert(
      report.steps.at(-1).ok,
      `Purchase upload failed: ${report.steps.at(-1).text}`,
    );
    const uploadedPurchaseDocumentId = report.steps.at(-1).json?.document?.id;
    assert(uploadedPurchaseDocumentId, "Expected purchase upload to return document id.");

    report.steps.push(
      await requestJson(
        context.request,
        "extract-purchase-document",
        "POST",
        `${appUrl}/api/workspaces/${workspaceSlug}/finance/documents/${uploadedPurchaseDocumentId}/extract`,
      ),
    );
    assert(
      report.steps.at(-1).ok,
      `Purchase extract failed: ${report.steps.at(-1).text}`,
    );
    assert(
      report.steps.at(-1).ok,
      `Purchase extract failed: ${report.steps.at(-1).text}`,
    );
    assertDuplicateExtractOutcome(
      report.steps.at(-1),
      workspacePolicy,
      "extract-purchase-document",
    );
    report.steps.push(
      await assertExtractedDocumentState(
        uploadedPurchaseDocumentId,
        {
          status: "PENDING_INTERNAL_REVIEW",
          resolvedSqlObjectType: "SUPPLIERINVOICE",
          businessDirection: "PURCHASE_PAYABLE",
        },
        "extract-purchase-document-state",
      ),
    );

    report.steps.push(
      await requestJson(
        context.request,
        "purchase-invalid-draft-sql-object",
        "PATCH",
        `${appUrl}/api/workspaces/${workspaceSlug}/finance/documents/${documentIds.purchaseAwaitingBusinessId}`,
        {
          resolvedSqlObjectType: "NOT_A_REAL_SQL_OBJECT",
        },
      ),
    );
    assert(
      !report.steps.at(-1).ok && report.steps.at(-1).status === 400,
      `Expected invalid draft SQL object to return 400, received ${report.steps.at(-1).status}: ${report.steps.at(-1).text}`,
    );

    report.steps.push(
      await requestJson(
        context.request,
        "purchase-invalid-business-confirmation",
        "POST",
        `${appUrl}/api/workspaces/${workspaceSlug}/finance/documents/${documentIds.purchaseAwaitingBusinessId}/business-confirmation`,
        {
          resolvedSqlObjectType: "NOT_A_REAL_SQL_OBJECT",
          businessDirection: "PURCHASE_PAYABLE",
          counterpartyRole: "SUPPLIER",
          partyContactId: documentIds.supplierContactId,
        },
      ),
    );
    assert(
      !report.steps.at(-1).ok && report.steps.at(-1).status === 400,
      `Expected invalid business confirmation SQL object to return 400, received ${report.steps.at(-1).status}: ${report.steps.at(-1).text}`,
    );

    report.steps.push(
      await requestJson(
        context.request,
        "purchase-business-confirmation",
        "POST",
        `${appUrl}/api/workspaces/${workspaceSlug}/finance/documents/${documentIds.purchaseAwaitingBusinessId}/business-confirmation`,
        {
          resolvedSqlObjectType: "PURCHASEINVOICE",
          businessDirection: "PURCHASE_PAYABLE",
          counterpartyRole: "SUPPLIER",
          partyContactId: documentIds.supplierContactId,
        },
      ),
    );
    assert(
      report.steps.at(-1).ok,
      `Purchase business confirmation failed: ${report.steps.at(-1).text}`,
    );

    report.steps.push(
      await assertResolvedSqlObjectType(
        documentIds.purchaseAwaitingBusinessId,
        "SUPPLIERINVOICE",
        "purchase-business-confirmation-normalized",
      ),
    );

    report.steps.push(
      await requestJson(
        context.request,
        "purchase-sync-sql-before-accountant-confirmation",
        "POST",
        `${appUrl}/api/workspaces/${workspaceSlug}/finance/documents/${documentIds.purchaseAwaitingBusinessId}/sync-sql`,
      ),
    );
    assert(
      !report.steps.at(-1).ok && report.steps.at(-1).status === 400,
      `Expected sync-sql before accountant confirmation to return 400, received ${report.steps.at(-1).status}: ${report.steps.at(-1).text}`,
    );

    report.steps.push(
      await requestJson(
        context.request,
        "purchase-accountant-confirmation",
        "POST",
        `${appUrl}/api/workspaces/${workspaceSlug}/finance/documents/${documentIds.purchaseAwaitingBusinessId}/internal-confirmation`,
        { mode: "ACCOUNTANT" },
      ),
    );
    assert(
      report.steps.at(-1).ok,
      `Purchase accountant confirmation failed: ${report.steps.at(-1).text}`,
    );
    assert(
      report.steps.at(-1).json?.syncResult?.sqlDocNo,
      "Expected purchase accountant confirmation to return sqlDocNo.",
    );
    assertSyncOutcome(
      report.steps.at(-1),
      "purchase-accountant-confirmation",
    );

    report.steps.push(
      await requestJson(
        context.request,
        "purchase-sql-result",
        "GET",
        `${appUrl}/api/workspaces/${workspaceSlug}/finance/documents/${documentIds.purchaseAwaitingBusinessId}/sql-result`,
      ),
    );
    assert(
      report.steps.at(-1).ok,
      `Purchase SQL result failed: ${report.steps.at(-1).text}`,
    );
    assertSqlResult(report.steps.at(-1), "purchase-sql-result");

    report.steps.push(
      await requestJson(
        context.request,
        "sales-accountant-confirmation",
        "POST",
        `${appUrl}/api/workspaces/${workspaceSlug}/finance/documents/${documentIds.salesAwaitingAccountantId}/internal-confirmation`,
        { mode: "ACCOUNTANT" },
      ),
    );
    assert(
      report.steps.at(-1).ok,
      `Sales accountant confirmation failed: ${report.steps.at(-1).text}`,
    );
    assert(
      report.steps.at(-1).json?.syncResult?.sqlDocNo,
      "Expected sales accountant confirmation to return sqlDocNo.",
    );
    assertSyncOutcome(
      report.steps.at(-1),
      "sales-accountant-confirmation",
    );

    report.steps.push(
      await requestJson(
        context.request,
        "sales-sql-result",
        "GET",
        `${appUrl}/api/workspaces/${workspaceSlug}/finance/documents/${documentIds.salesAwaitingAccountantId}/sql-result`,
      ),
    );
    assert(
      report.steps.at(-1).ok,
      `Sales SQL result failed: ${report.steps.at(-1).text}`,
    );
    assertSqlResult(report.steps.at(-1), "sales-sql-result");

    assert(
      documentIds.salesPendingCustomerToken,
      "Expected a pending customer confirmation token for scenario A high-risk document.",
    );

    report.steps.push(
      await requestJson(
        context.request,
        "public-customer-confirmation",
        "POST",
        `${appUrl}/api/public/finance/customer-confirmation`,
        {
          token: documentIds.salesPendingCustomerToken,
          decision: "APPROVE",
          comment: "Approved by automated backend smoke.",
        },
      ),
    );
    assert(
      report.steps.at(-1).ok,
      `Public customer confirmation failed: ${report.steps.at(-1).text}`,
    );
    assertSyncOutcome(
      report.steps.at(-1),
      "public-customer-confirmation",
    );

    report.steps.push(
      await requestJson(
        context.request,
        "send-customer-confirmation-missing-email",
        "POST",
        `${appUrl}/api/workspaces/${workspaceSlug}/finance/documents/${documentIds.customerEmailFailedId}/send-customer-confirmation`,
      ),
    );
    assert(
      !report.steps.at(-1).ok && report.steps.at(-1).status === 400,
      `Expected missing-email customer confirmation send to return 400, received ${report.steps.at(-1).status}: ${report.steps.at(-1).text}`,
    );
    assert(
      report.steps.at(-1).json?.refreshDocument === true,
      "Expected failed customer confirmation send to request document refresh.",
    );
    assert(
      typeof report.steps.at(-1).json?.error === "string" &&
        report.steps.at(-1).json.error.includes("does not have an email address"),
      "Expected failed customer confirmation send to report missing email.",
    );

    report.steps.push(
      await requestJson(
        context.request,
        "finance-ai-chat",
        "POST",
        `${appUrl}/api/workspaces/${workspaceSlug}/finance/ai/chat`,
        {
          query: "哪些客户确认邮件发送失败？",
        },
      ),
    );
    assert(
      report.steps.at(-1).ok,
      `Finance AI chat failed: ${report.steps.at(-1).text}`,
    );
    assert(
      Array.isArray(report.steps.at(-1).json?.assistantMessage?.citations),
      "Expected finance AI chat to return citations.",
    );
    assert(
      report.steps.at(-1).json?.assistantMessage?.citations?.length > 0,
      "Expected finance AI chat to return at least one citation.",
    );
    assert(
      report.steps.at(-1).json?.assistantMessage?.title ===
        "Failed customer confirmation emails",
      `Expected finance AI chat to surface failed-email evidence, received ${report.steps.at(-1).json?.assistantMessage?.title ?? "null"}.`,
    );
    assert(
      report.steps.at(-1).json?.assistantMessage?.citations?.some(
        (citation) => citation?.meta?.kind === "document",
      ),
      "Expected finance AI chat failed-email query to include at least one document citation.",
    );

    if (sqlMode === "real") {
      report.steps.push(
        await requestJson(
          context.request,
          "real-master-sync",
          "POST",
          `${appUrl}/api/workspaces/${workspaceSlug}/finance/master-sync`,
        ),
      );
      assertMasterSyncRun(report.steps.at(-1), "real-master-sync");
    }

    report.ok = true;
    await writeJson("report.json", report);
    await writeJson(`report-${sqlMode}.json`, report);
    console.log(JSON.stringify(report, null, 2));
  } finally {
    currentReport = null;
    await browser.close();
    await prisma.$disconnect();
  }
}

main().catch(async (error) => {
  const failure = currentReport || {
    ok: false,
    appUrl,
    workspaceSlug,
    sqlMode,
    checkedAt: new Date().toISOString(),
    steps: [],
  };
  failure.ok = false;
  failure.error = error instanceof Error ? error.message : String(error);
  await writeJson("report.json", failure);
  await writeJson(`report-${sqlMode}.json`, failure);
  console.error(JSON.stringify(failure, null, 2));
  process.exitCode = 1;
});
