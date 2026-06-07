import { createCipheriv, createHash, randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { PrismaClient } from "@prisma/client";

import {
  DEMO_AI_SESSION_TITLE,
  DEMO_DOCUMENT_SPECS,
  DEMO_MASTER_DATA,
  DEMO_SCENARIO_TAG,
  ensureFinanceScenarioSchema,
  financeDocumentHref,
  financeReviewHref,
  financeSyncJobsHref,
  resolveTargetWorkspace,
} from "./finance_scenario_demo_shared.mjs";

const prisma = new PrismaClient();
const workspaceSlug = process.env.WORKSPACE_SLUG || null;
const sqlAccessKey =
  process.env.FINANCE_DEMO_SQL_ACCESS_KEY ||
  process.env.SQL_API_ACCESS_KEY ||
  "demo-access-key.sql.my/APIUSER";
const sqlSecretKey =
  process.env.FINANCE_DEMO_SQL_SECRET_KEY ||
  process.env.SQL_API_SECRET_KEY ||
  "demo-secret-key";
const uploadRoot =
  process.env.FINANCE_UPLOAD_DIR ||
  path.join(process.cwd(), "data", "finance-uploads");

function sqlModeLabel(accessKey) {
  return accessKey.startsWith("demo-access-key") ? "demo" : "real";
}

function getOperatorEmails() {
  const raw =
    process.env.AUTH_INTERNAL_REVIEW_EMAILS ||
    process.env.INTERNAL_REVIEW_EMAILS ||
    process.env.INTERNAL_REVIEW_EMAIL ||
    "";

  return [...new Set(raw.split(",").map((value) => value.trim().toLowerCase()).filter(Boolean))];
}

function encryptSecret(value) {
  const iv = randomBytes(12);
  const secret = createHash("sha256")
    .update(
      process.env.FINANCE_SQL_CREDENTIALS_SECRET ||
        process.env.NEXTAUTH_SECRET ||
        process.env.AUTH_SECRET ||
        "dev-only-local-sql-credential-secret",
    )
    .digest();
  const cipher = createCipheriv("aes-256-gcm", secret, iv);
  const ciphertext = Buffer.concat([
    cipher.update(value, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString("base64")}:${authTag.toString("base64")}:${ciphertext.toString("base64")}`;
}

function relativeUploadPath(workspaceId, documentId, originalName) {
  const safeName =
    originalName
      .replace(/[^a-zA-Z0-9._-]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "") || `${documentId}.pdf`;
  return path.join(workspaceId, documentId, safeName);
}

function dateFromOffset(now, offsetMinutes) {
  return new Date(now.getTime() + offsetMinutes * 60 * 1000);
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

async function ensureDemoUpload(workspaceId, documentId, sourceFileName) {
  const relativePath = relativeUploadPath(workspaceId, documentId, sourceFileName);
  const absolutePath = path.join(uploadRoot, relativePath);
  await mkdir(path.dirname(absolutePath), { recursive: true });
  await writeFile(absolutePath, buildPdfBuffer(sourceFileName));
  return relativePath;
}

async function upsertMasterData(workspace, actorUserId, now) {
  await prisma.financeSqlConnection.upsert({
    where: { workspaceId: workspace.id },
    update: {
      accessKeyCiphertext: encryptSecret(sqlAccessKey),
      secretKeyCiphertext: encryptSecret(sqlSecretKey),
      syncEnabled: true,
      lastVerifiedAt: now,
      lastVerifiedStatus: "SUCCEEDED",
      lastVerificationError: null,
      lastSyncStatus: "SUCCEEDED",
      lastSyncFinishedAt: now,
    },
    create: {
      workspaceId: workspace.id,
      accessKeyCiphertext: encryptSecret(sqlAccessKey),
      secretKeyCiphertext: encryptSecret(sqlSecretKey),
      syncEnabled: true,
      lastVerifiedAt: now,
      lastVerifiedStatus: "SUCCEEDED",
      lastSyncStatus: "SUCCEEDED",
      lastSyncFinishedAt: now,
    },
  });

  await prisma.financeCompanyProfile.upsert({
    where: { workspaceId: workspace.id },
    update: {
      ...DEMO_MASTER_DATA.companyProfile,
      rawPayload: JSON.stringify({
        script: DEMO_SCENARIO_TAG,
        companyName: DEMO_MASTER_DATA.companyProfile.companyName,
      }),
      lastSyncedAt: now,
      sourceUpdatedAt: now,
    },
    create: {
      workspaceId: workspace.id,
      ...DEMO_MASTER_DATA.companyProfile,
      rawPayload: JSON.stringify({
        script: DEMO_SCENARIO_TAG,
        companyName: DEMO_MASTER_DATA.companyProfile.companyName,
      }),
      lastSyncedAt: now,
      sourceUpdatedAt: now,
    },
  });

  await prisma.financeAutomationPolicy.upsert({
    where: { workspaceId: workspace.id },
    update: DEMO_MASTER_DATA.automationPolicy,
    create: {
      workspaceId: workspace.id,
      ...DEMO_MASTER_DATA.automationPolicy,
    },
  });

  for (const contact of DEMO_MASTER_DATA.contacts) {
    await prisma.financeContact.upsert({
      where: {
        workspaceId_contactType_code: {
          workspaceId: workspace.id,
          contactType: contact.contactType,
          code: contact.code,
        },
      },
      update: {
        ...contact,
        syncStatus: "SYNCED",
        sourceType: contact.contactType === "SUPPLIER" ? "SUPPLIER" : "CUSTOMER",
        normalizedName: contact.name.toLowerCase(),
        roleGroupKey: contact.contactType,
        rawPayload: JSON.stringify({ script: DEMO_SCENARIO_TAG, code: contact.code }),
        sourceUpdatedAt: now,
        lastSyncedAt: now,
      },
      create: {
        workspaceId: workspace.id,
        ...contact,
        syncStatus: "SYNCED",
        sourceType: contact.contactType === "SUPPLIER" ? "SUPPLIER" : "CUSTOMER",
        normalizedName: contact.name.toLowerCase(),
        roleGroupKey: contact.contactType,
        rawPayload: JSON.stringify({ script: DEMO_SCENARIO_TAG, code: contact.code }),
        sourceUpdatedAt: now,
        lastSyncedAt: now,
      },
    });
  }

  for (const item of DEMO_MASTER_DATA.stockItems) {
    await prisma.financeStockItem.upsert({
      where: {
        workspaceId_code: {
          workspaceId: workspace.id,
          code: item.code,
        },
      },
      update: {
        ...item,
        rawPayload: JSON.stringify({ script: DEMO_SCENARIO_TAG, code: item.code }),
        active: true,
        sourceUpdatedAt: now,
        lastSyncedAt: now,
      },
      create: {
        workspaceId: workspace.id,
        ...item,
        rawPayload: JSON.stringify({ script: DEMO_SCENARIO_TAG, code: item.code }),
        active: true,
        sourceUpdatedAt: now,
        lastSyncedAt: now,
      },
    });
  }

  for (const taxCode of DEMO_MASTER_DATA.taxCodes) {
    await prisma.financeTaxCode.upsert({
      where: {
        workspaceId_code: {
          workspaceId: workspace.id,
          code: taxCode.code,
        },
      },
      update: {
        ...taxCode,
        rawPayload: JSON.stringify({ script: DEMO_SCENARIO_TAG, code: taxCode.code }),
        active: true,
        sourceUpdatedAt: now,
        lastSyncedAt: now,
      },
      create: {
        workspaceId: workspace.id,
        ...taxCode,
        rawPayload: JSON.stringify({ script: DEMO_SCENARIO_TAG, code: taxCode.code }),
        active: true,
        sourceUpdatedAt: now,
        lastSyncedAt: now,
      },
    });
  }

  for (const term of DEMO_MASTER_DATA.terms) {
    await prisma.financeTerm.upsert({
      where: {
        workspaceId_code: {
          workspaceId: workspace.id,
          code: term.code,
        },
      },
      update: {
        ...term,
        rawPayload: JSON.stringify({ script: DEMO_SCENARIO_TAG, code: term.code }),
        active: true,
        sourceUpdatedAt: now,
        lastSyncedAt: now,
      },
      create: {
        workspaceId: workspace.id,
        ...term,
        rawPayload: JSON.stringify({ script: DEMO_SCENARIO_TAG, code: term.code }),
        active: true,
        sourceUpdatedAt: now,
        lastSyncedAt: now,
      },
    });
  }

  await prisma.financeMasterSyncRun.deleteMany({
    where: {
      workspaceId: workspace.id,
      rawSummaryJson: {
        contains: DEMO_SCENARIO_TAG,
      },
    },
  });

  await prisma.financeMasterSyncRun.create({
    data: {
      workspaceId: workspace.id,
      triggerType: "MANUAL",
      status: "SUCCEEDED",
      requestedByUserId: actorUserId,
      startedAt: dateFromOffset(now, -20),
      finishedAt: dateFromOffset(now, -19),
      companyProfileCount: 1,
      customerCount: 2,
      supplierCount: 1,
      stockItemCount: 2,
      taxCount: 2,
      termsCount: 2,
      rawSummaryJson: JSON.stringify({
        script: DEMO_SCENARIO_TAG,
        generatedAt: now.toISOString(),
      }),
    },
  });
}

async function ensureOperatorWorkspaceMembership(workspace) {
  const [operatorEmail] = getOperatorEmails();

  if (!operatorEmail) {
    return null;
  }

  const operator = await prisma.user.upsert({
    where: { email: operatorEmail },
    update: {
      name: "Finance Demo Reviewer",
      role: "ADMIN",
      internalReviewAccess: true,
    },
    create: {
      email: operatorEmail,
      name: "Finance Demo Reviewer",
      role: "ADMIN",
      internalReviewAccess: true,
    },
  });

  const existingMembership = await prisma.membership.findFirst({
    where: {
      userId: operator.id,
      workspaceId: workspace.id,
    },
    select: { id: true },
  });

  await prisma.membership.updateMany({
    where: { userId: operator.id },
    data: { isDefault: false },
  });

  if (existingMembership) {
    await prisma.membership.update({
      where: { id: existingMembership.id },
      data: {
        role: "OWNER",
        isDefault: true,
      },
    });
  } else {
    await prisma.membership.create({
      data: {
        userId: operator.id,
        workspaceId: workspace.id,
        role: "OWNER",
        isDefault: true,
      },
    });
  }

  return operator.id;
}

async function upsertDocument(workspace, actorUserId, contactMap, spec, now) {
  let document = await prisma.financeDocument.findFirst({
    where: {
      workspaceId: workspace.id,
      sourceFileName: spec.sourceFileName,
    },
    select: { id: true },
  });

  if (!document) {
    document = await prisma.financeDocument.create({
      data: {
        workspaceId: workspace.id,
        documentType: spec.documentType,
        sourceFileName: spec.sourceFileName,
        sourceFileUrl: "pending",
        mimeType: "application/pdf",
        uploadedByUserId: actorUserId,
      },
      select: { id: true },
    });
  }

  const relativePath = await ensureDemoUpload(workspace.id, document.id, spec.sourceFileName);
  const createdAt = dateFromOffset(now, spec.createdOffsetMinutes);

  await prisma.financeDocument.update({
    where: { id: document.id },
    data: {
      documentType: spec.documentType,
      sourceFileName: spec.sourceFileName,
      sourceFileUrl: relativePath,
      mimeType: "application/pdf",
      uploadedByUserId: actorUserId,
      status: spec.status,
      reviewMode: spec.reviewMode,
      currentStep: spec.currentStep,
      createdAt,
      updatedAt: createdAt,
    },
  });

  await prisma.financeDocumentExtraction.deleteMany({
    where: { documentId: document.id },
  });

  await prisma.financeDocumentExtraction.create({
    data: {
      documentId: document.id,
      ocrText: `${spec.sourceFileName} OCR placeholder`,
      structuredJson: JSON.stringify(spec.extraction.structuredData),
      confidenceScore: spec.extraction.confidenceScore,
      riskFlagsJson: JSON.stringify(spec.extraction.riskFlags),
      modelName: "demo-scenario-model",
      extractionVersion: DEMO_SCENARIO_TAG,
      createdAt,
    },
  });

  await prisma.financeDocumentHeader.upsert({
    where: { documentId: document.id },
    update: {
      partyContactId: spec.header.partyContactCode
        ? contactMap.get(spec.header.partyContactCode)?.id || null
        : null,
      docNo: spec.header.docNo,
      docDate: spec.header.docDate ? new Date(spec.header.docDate) : null,
      currencyCode: spec.header.currencyCode,
      description: spec.header.description,
      paymentTermCode: spec.header.paymentTermCode,
      taxCode: spec.header.taxCode,
      subtotalAmount: spec.header.subtotalAmount,
      taxAmount: spec.header.taxAmount,
      totalAmount: spec.header.totalAmount,
      resolvedSqlObjectType: spec.header.resolvedSqlObjectType,
      businessDirection: spec.header.businessDirection,
      counterpartyRole: spec.header.counterpartyRole,
      businessConfirmationStatus: spec.header.businessConfirmationStatus,
      businessConfirmedByUserId:
        spec.header.businessConfirmationStatus === "CONFIRMED" ? actorUserId : null,
      businessConfirmedAt:
        spec.header.businessConfirmationStatus === "CONFIRMED"
          ? createdAt
          : null,
      riskLevel: spec.header.riskLevel,
      riskReasonsJson: JSON.stringify(spec.header.riskReasons),
      syncDecision: spec.header.syncDecision,
      syncDecisionPolicySnapshotJson: JSON.stringify({
        script: DEMO_SCENARIO_TAG,
        normalRequiresAccountantConfirmation:
          DEMO_MASTER_DATA.automationPolicy.normalRequiresAccountantConfirmation,
        highRiskRequiresConfirmation:
          DEMO_MASTER_DATA.automationPolicy.highRiskRequiresConfirmation,
        highRiskConfirmationMode:
          DEMO_MASTER_DATA.automationPolicy.highRiskConfirmationMode,
      }),
      accountantConfirmedByUserId:
        spec.header.finalConfirmationMode === "ACCOUNTANT" ? actorUserId : null,
      accountantConfirmedAt:
        spec.header.finalConfirmationMode === "ACCOUNTANT"
          ? dateFromOffset(now, spec.header.confirmedAtOffsetMinutes || 0)
          : null,
      customerConfirmedByUserId:
        spec.header.finalConfirmationMode === "CUSTOMER" ? actorUserId : null,
      customerConfirmedAt: spec.header.customerConfirmedAtOffsetMinutes
        ? dateFromOffset(now, spec.header.customerConfirmedAtOffsetMinutes)
        : spec.header.finalConfirmationMode === "CUSTOMER"
          ? createdAt
          : null,
      finalConfirmationMode: spec.header.finalConfirmationMode,
      confirmedByUserId: spec.header.finalConfirmationMode ? actorUserId : null,
      confirmedAt: spec.header.confirmedAtOffsetMinutes
        ? dateFromOffset(now, spec.header.confirmedAtOffsetMinutes)
        : spec.header.finalConfirmationMode
          ? createdAt
          : null,
      updatedAt: createdAt,
    },
    create: {
      documentId: document.id,
      partyContactId: spec.header.partyContactCode
        ? contactMap.get(spec.header.partyContactCode)?.id || null
        : null,
      docNo: spec.header.docNo,
      docDate: spec.header.docDate ? new Date(spec.header.docDate) : null,
      currencyCode: spec.header.currencyCode,
      description: spec.header.description,
      paymentTermCode: spec.header.paymentTermCode,
      taxCode: spec.header.taxCode,
      subtotalAmount: spec.header.subtotalAmount,
      taxAmount: spec.header.taxAmount,
      totalAmount: spec.header.totalAmount,
      resolvedSqlObjectType: spec.header.resolvedSqlObjectType,
      businessDirection: spec.header.businessDirection,
      counterpartyRole: spec.header.counterpartyRole,
      businessConfirmationStatus: spec.header.businessConfirmationStatus,
      businessConfirmedByUserId:
        spec.header.businessConfirmationStatus === "CONFIRMED" ? actorUserId : null,
      businessConfirmedAt:
        spec.header.businessConfirmationStatus === "CONFIRMED"
          ? createdAt
          : null,
      riskLevel: spec.header.riskLevel,
      riskReasonsJson: JSON.stringify(spec.header.riskReasons),
      syncDecision: spec.header.syncDecision,
      syncDecisionPolicySnapshotJson: JSON.stringify({
        script: DEMO_SCENARIO_TAG,
        normalRequiresAccountantConfirmation:
          DEMO_MASTER_DATA.automationPolicy.normalRequiresAccountantConfirmation,
        highRiskRequiresConfirmation:
          DEMO_MASTER_DATA.automationPolicy.highRiskRequiresConfirmation,
        highRiskConfirmationMode:
          DEMO_MASTER_DATA.automationPolicy.highRiskConfirmationMode,
      }),
      accountantConfirmedByUserId:
        spec.header.finalConfirmationMode === "ACCOUNTANT" ? actorUserId : null,
      accountantConfirmedAt:
        spec.header.finalConfirmationMode === "ACCOUNTANT"
          ? dateFromOffset(now, spec.header.confirmedAtOffsetMinutes || 0)
          : null,
      customerConfirmedByUserId:
        spec.header.finalConfirmationMode === "CUSTOMER" ? actorUserId : null,
      customerConfirmedAt: spec.header.customerConfirmedAtOffsetMinutes
        ? dateFromOffset(now, spec.header.customerConfirmedAtOffsetMinutes)
        : spec.header.finalConfirmationMode === "CUSTOMER"
          ? createdAt
          : null,
      finalConfirmationMode: spec.header.finalConfirmationMode,
      confirmedByUserId: spec.header.finalConfirmationMode ? actorUserId : null,
      confirmedAt: spec.header.confirmedAtOffsetMinutes
        ? dateFromOffset(now, spec.header.confirmedAtOffsetMinutes)
        : spec.header.finalConfirmationMode
          ? createdAt
          : null,
      createdAt,
      updatedAt: createdAt,
    },
  });

  await prisma.financeDocumentLineItem.deleteMany({
    where: { documentId: document.id },
  });

  await prisma.financeDocumentLineItem.createMany({
    data: spec.lineItems.map((lineItem) => ({
      documentId: document.id,
      seq: lineItem.seq,
      itemCode: lineItem.itemCode,
      description: lineItem.description,
      qty: lineItem.qty,
      uom: lineItem.uom,
      unitPrice: lineItem.unitPrice,
      taxCode: lineItem.taxCode,
      taxRateText: lineItem.taxRateText,
      amount: lineItem.amount,
      accountCode: lineItem.accountCode,
      rawJson: JSON.stringify({ script: DEMO_SCENARIO_TAG, seq: lineItem.seq }),
      createdAt,
      updatedAt: createdAt,
    })),
  });

  await prisma.financeApprovalTask.deleteMany({
    where: { documentId: document.id },
  });

  if (spec.approvals.length) {
    await prisma.financeApprovalTask.createMany({
      data: spec.approvals.map((approval, index) => ({
        documentId: document.id,
        approvalType: approval.approvalType,
        status: approval.status,
        assignedToUserId: approval.assignedToActor ? actorUserId : null,
        customerEmail: approval.customerEmail || null,
        customerToken: approval.customerToken || null,
        sentCount: approval.sentCount || 0,
        lastSentAt: approval.lastSentOffsetMinutes
          ? dateFromOffset(now, approval.lastSentOffsetMinutes)
          : null,
        lastDeliveryStatus: approval.lastDeliveryStatus || null,
        lastDeliveryError: approval.lastDeliveryError || null,
        decision: approval.decision || null,
        decidedAt: approval.decidedAtOffsetMinutes
          ? dateFromOffset(now, approval.decidedAtOffsetMinutes)
          : null,
        createdAt: new Date(createdAt.getTime() + index * 1000),
        updatedAt: new Date(createdAt.getTime() + index * 1000),
      })),
    });
  }

  await prisma.financeSqlSyncJob.deleteMany({
    where: {
      workspaceId: workspace.id,
      entityId: document.id,
    },
  });

  if (spec.syncJob) {
    await prisma.financeSqlSyncJob.create({
      data: {
        workspaceId: workspace.id,
        entityType: spec.syncJob.entityType,
        entityId: document.id,
        sqlObjectType: spec.syncJob.sqlObjectType,
        status: spec.syncJob.status,
        attemptCount: spec.syncJob.attemptCount,
        lastErrorMessage: spec.syncJob.lastErrorMessage || null,
        createdAt,
        finishedAt: spec.syncJob.finishedOffsetMinutes
          ? dateFromOffset(now, spec.syncJob.finishedOffsetMinutes)
          : null,
        updatedAt: spec.syncJob.finishedOffsetMinutes
          ? dateFromOffset(now, spec.syncJob.finishedOffsetMinutes)
          : createdAt,
        logs: {
          create: {
            requestPayload: JSON.stringify(spec.syncJob.requestPayload),
            responsePayload: JSON.stringify(spec.syncJob.responsePayload),
            httpStatus: spec.syncJob.httpStatus,
            resultStatus: spec.syncJob.resultStatus,
            errorCategory: spec.syncJob.errorCategory || null,
            createdAt: spec.syncJob.finishedOffsetMinutes
              ? dateFromOffset(now, spec.syncJob.finishedOffsetMinutes)
              : createdAt,
          },
        },
      },
    });
  }

  return {
    id: document.id,
    key: spec.key,
    sourceFileName: spec.sourceFileName,
    status: spec.status,
    docNo: spec.header.docNo,
    contactCode: spec.header.partyContactCode,
  };
}

async function upsertAiSession(workspace, documents, now) {
  const documentByKey = new Map(documents.map((document) => [document.key, document]));
  const emailFailureDocument = documentByKey.get("scenario-e-customer-email-failed");
  const purchaseFailureDocument = documentByKey.get("scenario-c-purchase-sync-failed-missing-account");
  const pendingCustomerDocument = documentByKey.get("scenario-a-high-risk-pending-customer");

  let session = await prisma.financeAiChatSession.findFirst({
    where: {
      workspaceId: workspace.id,
      title: DEMO_AI_SESSION_TITLE,
    },
  });

  if (!session) {
    session = await prisma.financeAiChatSession.create({
      data: {
        workspaceId: workspace.id,
        title: DEMO_AI_SESSION_TITLE,
      },
    });
  } else {
    await prisma.financeAiChatMessage.deleteMany({
      where: { sessionId: session.id },
    });
    await prisma.financeAiChatSession.update({
      where: { id: session.id },
      data: { updatedAt: now },
    });
  }

  await prisma.financeAiChatMessage.create({
    data: {
      sessionId: session.id,
      role: "USER",
      content: "哪些票据需要我今天优先处理？",
      createdAt: dateFromOffset(now, -5),
    },
  });

  const citations = [
    {
      label: "客户确认邮件发送失败",
      href: financeDocumentHref(workspace.slug, emailFailureDocument.id),
      summary: "Blue Palm Resort 这张高风险销售票据还没发出客户确认邮件，原因是客商邮箱缺失。",
      meta: {
        kind: "document",
        status: "PENDING_CUSTOMER_CONFIRMATION",
        counterparty: "Blue Palm Resort",
        amount: "2500.00",
        riskLevel: "HIGH_RISK",
        deliveryStatus: "FAILED",
        sentCount: 0,
        error: "The selected customer/supplier does not have an email address.",
        errorLabel: "未配置客商邮箱",
        documentType: "SALES_RECEIVABLE",
      },
    },
    {
      label: "采购票据缺科目同步失败",
      href: financeSyncJobsHref(workspace.slug, purchaseFailureDocument.id),
      summary: "PI-DEMO-003 最近一次回写失败，错误标签是票据行缺少科目。",
      meta: {
        kind: "document",
        status: "SYNC_FAILED",
        counterparty: "Best Supplies Manufacturing",
        amount: "2400.00",
        targetSqlObject: "SUPPLIERINVOICE",
        sqlDocNo: "PI-DEMO-003",
        syncJobStatus: "FAILED",
        httpStatus: 422,
        error: "Line items are missing account codes.",
        errorLabel: "票据行缺少科目",
        documentType: "PURCHASE_INVOICE",
      },
    },
    {
      label: "待业务归属确认",
      href: financeReviewHref(workspace.slug, "open"),
      summary: "PI-DEMO-001 还没确认供应商归属，当前卡在业务归属确认。",
      meta: {
        kind: "review",
        status: "REQUIRES_BUSINESS_CONFIRMATION",
        counterparty: "Best Supplies Manufacturing",
        amount: "1200.00",
        documentType: "PURCHASE_INVOICE",
      },
    },
    {
      label: "待客户确认",
      href: financeDocumentHref(workspace.slug, pendingCustomerDocument.id),
      summary: "SI-DEMO-002 已发送客户确认邮件，等待客户或会计确认后才能同步。",
      meta: {
        kind: "document",
        status: "PENDING_CUSTOMER_CONFIRMATION",
        counterparty: "Acme Hotel Kuala Lumpur",
        amount: "8250.00",
        riskLevel: "HIGH_RISK",
        deliveryStatus: "SENT",
        sentCount: 1,
        documentType: "SALES_RECEIVABLE",
      },
    },
    {
      label: "客户确认邮件失败队列",
      href: financeReviewHref(workspace.slug, "customer", { delivery: "failed" }),
      summary: "当前工作区至少有 1 张客户确认邮件失败的票据，建议先补邮箱再重发。",
      meta: {
        kind: "review",
        status: "PENDING_CUSTOMER_CONFIRMATION",
      },
    },
  ];

  await prisma.financeAiChatMessage.create({
    data: {
      sessionId: session.id,
      role: "ASSISTANT",
      content: [
        "今天建议优先处理 3 类票据：",
        "1. Blue Palm Resort 的高风险销售票据还没发出客户确认邮件，需要先补邮箱。",
        "2. PI-DEMO-003 因为票据行缺少科目导致回写 SQL 失败，需要补 accountCode。",
        "3. PI-DEMO-001 还没确认供应商归属，先把业务归属确认完再进入后续审批或同步。",
      ].join("\n"),
      citationsJson: JSON.stringify(citations),
      createdAt: dateFromOffset(now, -4),
    },
  });

  return session.id;
}

async function main() {
  const now = new Date();
  await ensureFinanceScenarioSchema(prisma);
  const workspace = await resolveTargetWorkspace(prisma, workspaceSlug);
  const operatorUserId = await ensureOperatorWorkspaceMembership(workspace);
  const actorUserId = operatorUserId || workspace.memberships[0]?.userId || null;

  await upsertMasterData(workspace, actorUserId, now);

  const contacts = await prisma.financeContact.findMany({
    where: {
      workspaceId: workspace.id,
      code: {
        in: DEMO_MASTER_DATA.contacts.map((contact) => contact.code),
      },
    },
  });
  const contactMap = new Map(contacts.map((contact) => [contact.code, contact]));

  const seededDocuments = [];
  for (const spec of DEMO_DOCUMENT_SPECS) {
    seededDocuments.push(
      await upsertDocument(workspace, actorUserId, contactMap, spec, now),
    );
  }

  const sessionId = await upsertAiSession(workspace, seededDocuments, now);

  console.log(`Prepared finance scenario demo data for workspace: ${workspace.slug}`);
  console.log(`SQL mode: ${sqlModeLabel(sqlAccessKey)}`);
  console.log(`AI session: ${sessionId}`);
  for (const document of seededDocuments) {
    console.log(`- ${document.key}: ${document.status} (${document.docNo})`);
  }
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
