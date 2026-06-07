import { decryptSecret } from "@/lib/finance/crypto";
import { classifyFinanceError } from "@/lib/finance/error-categorization";
import {
  LEGACY_COMPAT_PURCHASE_SIDE_SQL_ENTITY_TYPES,
  normalizeFinanceResolvedSqlObjectType,
} from "@/lib/finance/sql-object";
import { prisma } from "@/lib/prisma";

import { sqlSignedRequest } from "@/lib/finance/sql-api";

function toSqlDate(value: Date | null | undefined) {
  if (!value) {
    return new Date().toISOString().slice(0, 10);
  }

  return value.toISOString().slice(0, 10);
}

function decimalToString(value: unknown, fallback = "0.00") {
  if (value === null || value === undefined) {
    return fallback;
  }

  if (typeof value === "number") {
    return value.toFixed(2);
  }

  if (typeof value === "string") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed.toFixed(2) : fallback;
  }

  if (typeof value === "object" && value && "toString" in value) {
    const parsed = Number(String(value));
    return Number.isFinite(parsed) ? parsed.toFixed(2) : fallback;
  }

  return fallback;
}

function buildGeneratedDocNo(documentId: string) {
  const timestamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15);
  return `PI-AI-${timestamp}-${documentId.slice(-6).toUpperCase()}`;
}

function parseJsonPayload(value: string | null | undefined) {
  if (!value) {
    return null;
  }

  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}

function extractSqlDocNo(payload: unknown) {
  if (!payload || typeof payload !== "object") {
    return null;
  }

  const record = payload as Record<string, unknown>;

  if (typeof record.docno === "string" && record.docno.trim()) {
    return record.docno;
  }

  for (const key of ["post", "verify"]) {
    const nested = record[key];
    if (!nested || typeof nested !== "object") {
      continue;
    }

    const nestedRecord = nested as Record<string, unknown>;
    if (typeof nestedRecord.docno === "string" && nestedRecord.docno.trim()) {
      return nestedRecord.docno;
    }

    for (const arrayKey of ["data", "items", "results", "value"]) {
      const items = nestedRecord[arrayKey];
      if (!Array.isArray(items)) {
        continue;
      }

      for (const item of items) {
        if (
          item &&
          typeof item === "object" &&
          typeof (item as Record<string, unknown>).docno === "string" &&
          (item as Record<string, unknown>).docno
        ) {
          return String((item as Record<string, unknown>).docno);
        }
      }
    }
  }

  return null;
}

function resolvePurchaseSyncTarget(resolvedSqlObjectType: string | null | undefined) {
  const normalizedObjectType =
    normalizeFinanceResolvedSqlObjectType(resolvedSqlObjectType);

  if (normalizedObjectType === "SUPPLIERINVOICE") {
    return {
      entityType: "SUPPLIERINVOICE" as const,
      sqlObjectType: "supplierinvoice",
      path: "/supplierinvoice",
      verifyPath: "/supplierinvoice/",
      postingStep: "posting_supplierinvoice",
      syncedStep: "synced_supplierinvoice",
      syncName: "supplierinvoice",
    };
  }

  throw new Error("This document is not confirmed for SQL purchase-side sync.");
}

export async function syncDocumentToPurchaseInvoice(input: {
  workspaceId: string;
  documentId: string;
}) {
  const document = await prisma.financeDocument.findFirst({
    where: {
      id: input.documentId,
      workspaceId: input.workspaceId,
    },
    include: {
      header: {
        include: {
          partyContact: true,
        },
      },
      lineItems: {
        orderBy: { seq: "asc" },
      },
      workspace: {
        include: {
          financeSqlConnection: true,
        },
      },
    },
  });

  if (!document) {
    throw new Error("Document not found in this workspace.");
  }

  if (!document.header) {
    throw new Error("Document header is missing. Run extraction first.");
  }
  const header = document.header;

  if (header.businessConfirmationStatus !== "CONFIRMED") {
    throw new Error("Supplier and SQL object must be confirmed before sync.");
  }

  if (
    header.syncDecision === "REQUIRES_ACCOUNTANT_CONFIRMATION" &&
    !header.accountantConfirmedAt
  ) {
    throw new Error("This document still requires accountant confirmation before SQL sync.");
  }

  if (
    header.syncDecision === "REQUIRES_ACCOUNTANT_OR_CUSTOMER_CONFIRMATION" &&
    !header.accountantConfirmedAt &&
    !header.customerConfirmedAt
  ) {
    throw new Error(
      "This document still requires accountant or customer confirmation before SQL sync.",
    );
  }

  const target = resolvePurchaseSyncTarget(header.resolvedSqlObjectType);

  if (!header.partyContact) {
    throw new Error("A supplier must be selected before sync.");
  }

  if (!document.workspace.financeSqlConnection) {
    throw new Error("Workspace SQL credentials are not configured.");
  }

  const accessKey = decryptSecret(
    document.workspace.financeSqlConnection.accessKeyCiphertext,
  );
  const secretKey = decryptSecret(
    document.workspace.financeSqlConnection.secretKeyCiphertext,
  );
  const stockItems = await prisma.financeStockItem.findMany({
    where: {
      workspaceId: input.workspaceId,
      code: {
        in: document.lineItems
          .map((line) => line.itemCode)
          .filter((value): value is string => Boolean(value)),
      },
      active: true,
    },
  });
  const taxCodes = await prisma.financeTaxCode.findMany({
    where: {
      workspaceId: input.workspaceId,
      active: true,
    },
  });
  const stockItemMap = new Map(stockItems.map((item) => [item.code, item]));
  const taxMap = new Map(taxCodes.map((item) => [item.code, item]));
  const docNo = header.docNo || buildGeneratedDocNo(document.id);
  const totalAmount =
    decimalToString(header.totalAmount) !== "0.00"
      ? decimalToString(header.totalAmount)
      : decimalToString(header.subtotalAmount);

  const detailLines =
    document.lineItems.length > 0
      ? document.lineItems.map((line) => {
          const stockItem = line.itemCode
            ? stockItemMap.get(line.itemCode)
            : null;
          const accountCode = line.accountCode || stockItem?.purchaseAccount || "";
          const taxCode =
            line.taxCode || stockItem?.taxCode || header.taxCode || "";
          const taxRate = line.taxRateText || taxMap.get(taxCode)?.rateText || "";

          if (!accountCode) {
            throw new Error(
              `Line ${line.seq} is missing accountCode and no stock-item purchase account fallback was found.`,
            );
          }

          const amount = decimalToString(line.amount);

          return {
            dtlkey: 0,
            dockey: 0,
            seq: line.seq,
            account: accountCode,
            project: "",
            description:
              line.description ||
              stockItem?.description ||
              header.description ||
              `Purchase line ${line.seq}`,
            tax: taxCode,
            tariff: "",
            taxrate: taxRate,
            taxableamt: amount,
            taxamt: "0.00",
            localtaxamt: "0.00",
            exempted_taxrate: "",
            exempted_taxamt: "0.00",
            taxinclusive: Boolean(line.taxInclusive),
            amount,
            localamount: amount,
            amountwithtax: amount,
            fromdtlkey: 0,
            changed: true,
          };
        })
      : [
          {
            dtlkey: 0,
            dockey: 0,
            seq: 1,
            account: "",
            project: "",
            description: header.description || "AI imported purchase invoice",
            tax: header.taxCode || "",
            tariff: "",
            taxrate: "",
            taxableamt: totalAmount,
            taxamt: "0.00",
            localtaxamt: "0.00",
            exempted_taxrate: "",
            exempted_taxamt: "0.00",
            taxinclusive: false,
            amount: totalAmount,
            localamount: totalAmount,
            amountwithtax: totalAmount,
            fromdtlkey: 0,
            changed: true,
          },
        ];

  if (detailLines.some((line) => !line.account)) {
    throw new Error(
      "At least one purchase-side invoice detail line is missing accountCode. Please fill it before sync.",
    );
  }

  const payload = {
    dockey: 0,
    docno: docNo,
    docnoex: "",
    code: header.partyContact.sqlCode || header.partyContact.code,
    docdate: toSqlDate(header.docDate),
    postdate: toSqlDate(header.postDate || header.docDate),
    taxdate: toSqlDate(header.taxDate || header.docDate),
    journal: "",
    terms: header.paymentTermCode || header.partyContact.paymentTermCode || "",
    duedate: toSqlDate(header.docDate),
    description: header.description || "",
    area: "",
    agent: "",
    project: "",
    currencycode: header.currencyCode || header.partyContact.currencyCode || "",
    currencyrate: "1.00",
    docamt: totalAmount,
    localdocamt: totalAmount,
    paymentamt: "0.00",
    outstanding: totalAmount,
    fromdoctype: "",
    taxexemptno: "",
    cancelled: false,
    status: 0,
    updatecount: 0,
    attachments: "",
    note: "",
    approvestate: "",
    lastmodified: 0,
    sdsdocdetail: detailLines,
    docnosetkey: 0,
    changed: true,
  };

  const job = await prisma.financeSqlSyncJob.create({
    data: {
      workspaceId: input.workspaceId,
      entityType: target.entityType,
      entityId: input.documentId,
      sqlObjectType: target.sqlObjectType,
      status: "RUNNING",
      attemptCount: 1,
    },
  });

  await prisma.financeDocument.update({
    where: { id: input.documentId },
    data: {
      status: "SYNCING",
      currentStep: target.postingStep,
    },
  });

  try {
    await prisma.financeDocumentHeader.update({
      where: { documentId: input.documentId },
      data: { docNo },
    });

    const postResponse = await sqlSignedRequest({
      accessKey,
      secretKey,
      method: "POST",
      path: target.path,
      body: payload,
    });
    const verifyResponse = await sqlSignedRequest({
      accessKey,
      secretKey,
      method: "GET",
      path: target.verifyPath,
      query: { docno: docNo },
    });

    const combinedResponse = {
      post: postResponse.json,
      verify: verifyResponse.json,
    };

    await prisma.$transaction(async (tx) => {
      await tx.financeSqlSyncLog.create({
        data: {
          jobId: job.id,
          requestPayload: JSON.stringify(payload),
          responsePayload: JSON.stringify(combinedResponse),
          httpStatus: postResponse.status,
          resultStatus: "SUCCEEDED",
        },
      });

      await tx.financeSqlSyncJob.update({
        where: { id: job.id },
        data: {
          status: "SUCCEEDED",
          finishedAt: new Date(),
        },
      });

      await tx.financeDocument.update({
        where: { id: input.documentId },
        data: {
          status: "SYNCED",
          currentStep: target.syncedStep,
        },
      });

      await tx.financeDocumentHeader.update({
        where: { documentId: input.documentId },
        data: {
          finalConfirmationMode:
            header.syncDecision === "AUTO_SYNC"
              ? "AUTO"
              : header.accountantConfirmedAt
                ? "ACCOUNTANT"
                : header.customerConfirmedAt
                  ? "CUSTOMER"
                  : header.finalConfirmationMode,
        },
      });
    });

    return {
      payload,
      postResponse: postResponse.json,
      verifyResponse: verifyResponse.json,
      sqlDocNo: docNo,
      sqlDocKey:
        typeof postResponse.json === "object" &&
        postResponse.json &&
        "dockey" in postResponse.json
          ? String((postResponse.json as Record<string, unknown>).dockey ?? "")
          : null,
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : `Failed to sync SQL ${target.syncName}.`;
    const classifiedError = classifyFinanceError({ message });

    await prisma.$transaction(async (tx) => {
      await tx.financeSqlSyncLog.create({
        data: {
          jobId: job.id,
          requestPayload: JSON.stringify(payload),
          responsePayload: JSON.stringify({
            error: message,
          }),
          resultStatus: "FAILED",
          errorCategory: classifiedError.code,
        },
      });

      await tx.financeSqlSyncJob.update({
        where: { id: job.id },
        data: {
          status: "FAILED",
          finishedAt: new Date(),
          lastErrorMessage: message,
        },
      });

      await tx.financeDocument.update({
        where: { id: input.documentId },
        data: {
          status: "SYNC_FAILED",
          currentStep: "sync_failed",
        },
      });
    });

    throw error;
  }
}

export async function getLatestPurchaseInvoiceSyncResult(input: {
  workspaceId: string;
  documentId: string;
}) {
  const document = await prisma.financeDocument.findFirst({
    where: {
      id: input.documentId,
      workspaceId: input.workspaceId,
    },
    include: {
      header: true,
    },
  });

  if (!document) {
    throw new Error("Document not found in this workspace.");
  }

  const latestJob = await prisma.financeSqlSyncJob.findFirst({
    where: {
      workspaceId: input.workspaceId,
      entityType: {
        in: [...LEGACY_COMPAT_PURCHASE_SIDE_SQL_ENTITY_TYPES],
      },
      entityId: input.documentId,
    },
    orderBy: { createdAt: "desc" },
    include: {
      logs: {
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
  });

  const latestLog = latestJob?.logs[0] || null;
  const parsedRequest = parseJsonPayload(latestLog?.requestPayload);
  const parsedResponse = parseJsonPayload(latestLog?.responsePayload);
  const sqlDocNo = extractSqlDocNo(parsedResponse) || extractSqlDocNo(parsedRequest);

  return {
    documentStatus: document.status,
    sqlDocNo,
    latestJob: latestJob
      ? {
          id: latestJob.id,
          status: latestJob.status,
          lastErrorMessage: latestJob.lastErrorMessage,
          createdAt: latestJob.createdAt,
          finishedAt: latestJob.finishedAt,
        }
      : null,
    latestLog: latestLog
      ? {
          httpStatus: latestLog.httpStatus,
          resultStatus: latestLog.resultStatus,
          errorCategory: latestLog.errorCategory,
          requestPayload: parsedRequest,
          responsePayload: parsedResponse,
        }
      : null,
  };
}
