import type { FinanceCompanyProfile, FinanceContact } from "@prisma/client";

import {
  buildSyncDecisionAssessment,
  getWorkspaceAutomationPolicy,
} from "@/lib/finance/automation-policy";
import { normalizeEditableFinanceResolvedSqlObjectType } from "@/lib/finance/sql-object";
import { prisma } from "@/lib/prisma";

import type { FinanceExtractionResult } from "@/lib/finance/jmrai";

function normalizeLoose(value: string | null | undefined) {
  return (value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

function parseDate(value: string | null | undefined) {
  if (!value) {
    return null;
  }

  const next = new Date(value);
  return Number.isNaN(next.getTime()) ? null : next;
}

function pickCounterpartyName(
  extraction: FinanceExtractionResult,
  workspaceCompanyMatch: "seller" | "buyer" | "unknown",
) {
  if (workspaceCompanyMatch === "seller") {
    return extraction.buyer_name || extraction.suggested_customer_name;
  }

  if (workspaceCompanyMatch === "buyer") {
    return extraction.seller_name || extraction.suggested_customer_name;
  }

  return extraction.suggested_customer_name || extraction.buyer_name || extraction.seller_name;
}

function pickCounterpartyTaxNo(
  extraction: FinanceExtractionResult,
  workspaceCompanyMatch: "seller" | "buyer" | "unknown",
) {
  if (workspaceCompanyMatch === "seller") {
    return extraction.buyer_tax_no;
  }

  if (workspaceCompanyMatch === "buyer") {
    return extraction.seller_tax_no;
  }

  return extraction.buyer_tax_no || extraction.seller_tax_no;
}

function scoreCompanyCandidate(input: {
  profile: FinanceCompanyProfile | null;
  candidateName: string | null;
  candidateTaxNo: string | null;
}) {
  if (!input.profile) {
    return 0;
  }

  let score = 0;
  const normalizedCompanyName = normalizeLoose(input.profile.companyName);
  const normalizedCandidateName = normalizeLoose(input.candidateName);
  const normalizedCompanyTaxNo = normalizeLoose(input.profile.taxNo);
  const normalizedCandidateTaxNo = normalizeLoose(input.candidateTaxNo);

  if (
    normalizedCompanyTaxNo &&
    normalizedCandidateTaxNo &&
    normalizedCompanyTaxNo === normalizedCandidateTaxNo
  ) {
    score += 3;
  }

  if (
    normalizedCompanyName &&
    normalizedCandidateName &&
    normalizedCompanyName === normalizedCandidateName
  ) {
    score += 2;
  }

  return score;
}

export function resolveWorkspaceCompanyMatch(input: {
  extraction: FinanceExtractionResult;
  profile: FinanceCompanyProfile | null;
}) {
  if (input.extraction.workspace_company_match !== "unknown") {
    return input.extraction.workspace_company_match;
  }

  const sellerScore = scoreCompanyCandidate({
    profile: input.profile,
    candidateName: input.extraction.seller_name,
    candidateTaxNo: input.extraction.seller_tax_no,
  });
  const buyerScore = scoreCompanyCandidate({
    profile: input.profile,
    candidateName: input.extraction.buyer_name,
    candidateTaxNo: input.extraction.buyer_tax_no,
  });

  if (sellerScore > buyerScore && sellerScore > 0) {
    return "seller" as const;
  }

  if (buyerScore > sellerScore && buyerScore > 0) {
    return "buyer" as const;
  }

  return "unknown" as const;
}

function dedupeContacts(rows: FinanceContact[]) {
  const seen = new Set<string>();

  return rows.filter((row) => {
    if (seen.has(row.id)) {
      return false;
    }

    seen.add(row.id);
    return true;
  });
}

export async function matchSalesReceivableCustomer(input: {
  workspaceId: string;
  extraction: FinanceExtractionResult;
  profile: FinanceCompanyProfile | null;
}) {
  const workspaceCompanyMatch = resolveWorkspaceCompanyMatch({
    extraction: input.extraction,
    profile: input.profile,
  });
  const counterpartyName = pickCounterpartyName(
    input.extraction,
    workspaceCompanyMatch,
  );
  const counterpartyTaxNo = pickCounterpartyTaxNo(
    input.extraction,
    workspaceCompanyMatch,
  );
  const normalizedCounterpartyName = normalizeLoose(counterpartyName);
  const normalizedCounterpartyTaxNo = normalizeLoose(counterpartyTaxNo);

  const allCustomers = await prisma.financeContact.findMany({
    where: {
      workspaceId: input.workspaceId,
      contactType: "CUSTOMER",
      active: true,
    },
    orderBy: [{ updatedAt: "desc" }],
  });

  const taxMatches = normalizedCounterpartyTaxNo
    ? allCustomers.filter(
        (row) => normalizeLoose(row.taxNo) === normalizedCounterpartyTaxNo,
      )
    : [];

  const exactNameMatches = normalizedCounterpartyName
    ? allCustomers.filter(
        (row) => normalizeLoose(row.name) === normalizedCounterpartyName,
      )
    : [];

  const fuzzyNameMatches =
    !exactNameMatches.length && normalizedCounterpartyName
      ? allCustomers.filter((row) => {
          const normalizedName = normalizeLoose(row.name);
          return (
            normalizedName.includes(normalizedCounterpartyName) ||
            normalizedCounterpartyName.includes(normalizedName)
          );
        })
      : [];

  const candidates = dedupeContacts([
    ...taxMatches,
    ...exactNameMatches,
    ...fuzzyNameMatches,
  ]);

  let reason = "multiple_matches";
  if (workspaceCompanyMatch === "unknown") {
    reason = "workspace_company_unknown";
  } else if (!counterpartyName && !counterpartyTaxNo) {
    reason = "counterparty_missing";
  } else if (!candidates.length) {
    reason = "no_match";
  } else if (candidates.length === 1) {
    reason = "matched";
  }

  return {
    workspaceCompanyMatch,
    counterpartyName,
    counterpartyTaxNo,
    selectedContact: candidates.length === 1 ? candidates[0] : null,
    candidates,
    reason,
  };
}

export async function matchPurchasePayableSupplier(input: {
  workspaceId: string;
  extraction: FinanceExtractionResult;
  profile: FinanceCompanyProfile | null;
}) {
  const workspaceCompanyMatch = resolveWorkspaceCompanyMatch({
    extraction: input.extraction,
    profile: input.profile,
  });
  const counterpartyName = pickCounterpartyName(
    input.extraction,
    workspaceCompanyMatch,
  );
  const counterpartyTaxNo = pickCounterpartyTaxNo(
    input.extraction,
    workspaceCompanyMatch,
  );
  const normalizedCounterpartyName = normalizeLoose(counterpartyName);
  const normalizedCounterpartyTaxNo = normalizeLoose(counterpartyTaxNo);

  const allSuppliers = await prisma.financeContact.findMany({
    where: {
      workspaceId: input.workspaceId,
      contactType: "SUPPLIER",
      active: true,
    },
    orderBy: [{ updatedAt: "desc" }],
  });

  const taxMatches = normalizedCounterpartyTaxNo
    ? allSuppliers.filter(
        (row) => normalizeLoose(row.taxNo) === normalizedCounterpartyTaxNo,
      )
    : [];

  const exactNameMatches = normalizedCounterpartyName
    ? allSuppliers.filter(
        (row) => normalizeLoose(row.name) === normalizedCounterpartyName,
      )
    : [];

  const fuzzyNameMatches =
    !exactNameMatches.length && normalizedCounterpartyName
      ? allSuppliers.filter((row) => {
          const normalizedName = normalizeLoose(row.name);
          return (
            normalizedName.includes(normalizedCounterpartyName) ||
            normalizedCounterpartyName.includes(normalizedName)
          );
        })
      : [];

  const candidates = dedupeContacts([
    ...taxMatches,
    ...exactNameMatches,
    ...fuzzyNameMatches,
  ]);

  let reason = "multiple_matches";
  if (workspaceCompanyMatch === "unknown") {
    reason = "workspace_company_unknown";
  } else if (!counterpartyName && !counterpartyTaxNo) {
    reason = "counterparty_missing";
  } else if (!candidates.length) {
    reason = "no_match";
  } else if (candidates.length === 1) {
    reason = "matched";
  }

  return {
    workspaceCompanyMatch,
    counterpartyName,
    counterpartyTaxNo,
    selectedContact: candidates.length === 1 ? candidates[0] : null,
    candidates,
    reason,
  };
}

function jsonString(value: unknown) {
  return JSON.stringify(value);
}

export async function persistSalesReceivableExtraction(input: {
  workspaceId: string;
  documentId: string;
  extraction: FinanceExtractionResult;
  modelName: string;
}) {
  const profile = await prisma.financeCompanyProfile.findUnique({
    where: { workspaceId: input.workspaceId },
  });
  const customerMatch = await matchSalesReceivableCustomer({
    workspaceId: input.workspaceId,
    extraction: input.extraction,
    profile,
  });
  const policy = await getWorkspaceAutomationPolicy(input.workspaceId);
  const duplicateDetected = Boolean(
    input.extraction.invoice_number &&
      input.extraction.invoice_date &&
      typeof input.extraction.total_amount === "number" &&
      (await prisma.financeDocumentHeader.findFirst({
        where: {
          documentId: { not: input.documentId },
          docNo: input.extraction.invoice_number,
          docDate: parseDate(input.extraction.invoice_date),
          totalAmount: input.extraction.total_amount,
          document: {
            workspaceId: input.workspaceId,
          },
        },
        select: { id: true },
      })),
  );
  const assessment = buildSyncDecisionAssessment({
    policy,
    extraction: input.extraction,
    selectedContact: customerMatch.selectedContact,
    duplicateDetected,
    workspaceCompanyMatch: customerMatch.workspaceCompanyMatch,
  });
  const businessConfirmed =
    Boolean(customerMatch.selectedContact) &&
    customerMatch.workspaceCompanyMatch !== "unknown";
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    await tx.financeDocumentExtraction.create({
      data: {
        documentId: input.documentId,
        ocrText: null,
        structuredJson: jsonString(input.extraction),
        confidenceScore: input.extraction.confidence_score,
        riskFlagsJson: jsonString(input.extraction.risk_flags),
        modelName: input.modelName,
        extractionVersion: "v1",
      },
    });

    await tx.financeDocumentHeader.upsert({
      where: { documentId: input.documentId },
      create: {
        documentId: input.documentId,
        partyContactId: customerMatch.selectedContact?.id || null,
        docNo: input.extraction.invoice_number || null,
        docDate: parseDate(input.extraction.invoice_date),
        postDate: parseDate(input.extraction.invoice_date),
        taxDate: parseDate(input.extraction.invoice_date),
        currencyCode: input.extraction.currency_code || null,
        description: input.extraction.summary_description || null,
        paymentTermCode:
          customerMatch.selectedContact?.paymentTermCode || null,
        taxCode: null,
        subtotalAmount: input.extraction.subtotal_amount ?? null,
        taxAmount: input.extraction.tax_amount ?? null,
        totalAmount: input.extraction.total_amount ?? null,
        resolvedSqlObjectType: "CUSTOMERINVOICE",
        businessDirection: "SALES_RECEIVABLE",
        counterpartyRole: "CUSTOMER",
        businessConfirmationStatus: businessConfirmed ? "CONFIRMED" : "PENDING",
        businessConfirmedAt: businessConfirmed ? now : null,
        riskLevel: assessment.riskLevel,
        riskReasonsJson: jsonString(assessment.riskReasons),
        syncDecision: assessment.syncDecision,
        syncDecisionPolicySnapshotJson: jsonString(assessment.policySnapshot),
      },
      update: {
        partyContactId: customerMatch.selectedContact?.id || null,
        docNo: input.extraction.invoice_number || null,
        docDate: parseDate(input.extraction.invoice_date),
        postDate: parseDate(input.extraction.invoice_date),
        taxDate: parseDate(input.extraction.invoice_date),
        currencyCode: input.extraction.currency_code || null,
        description: input.extraction.summary_description || null,
        paymentTermCode:
          customerMatch.selectedContact?.paymentTermCode || null,
        subtotalAmount: input.extraction.subtotal_amount ?? null,
        taxAmount: input.extraction.tax_amount ?? null,
        totalAmount: input.extraction.total_amount ?? null,
        resolvedSqlObjectType: "CUSTOMERINVOICE",
        businessDirection: "SALES_RECEIVABLE",
        counterpartyRole: "CUSTOMER",
        businessConfirmationStatus: businessConfirmed ? "CONFIRMED" : "PENDING",
        businessConfirmedByUserId: null,
        businessConfirmedAt: businessConfirmed ? now : null,
        riskLevel: assessment.riskLevel,
        riskReasonsJson: jsonString(assessment.riskReasons),
        syncDecision: assessment.syncDecision,
        syncDecisionPolicySnapshotJson: jsonString(assessment.policySnapshot),
        accountantConfirmedByUserId: null,
        accountantConfirmedAt: null,
        customerConfirmedByUserId: null,
        customerConfirmedAt: null,
        finalConfirmationMode: businessConfirmed && assessment.syncDecision === "AUTO_SYNC" ? "AUTO" : null,
      },
    });

    await tx.financeDocumentLineItem.deleteMany({
      where: { documentId: input.documentId },
    });

    if (input.extraction.line_items.length) {
      await tx.financeDocumentLineItem.createMany({
        data: input.extraction.line_items.map((line) => ({
          documentId: input.documentId,
          seq: line.seq,
          itemCode: line.item_code,
          description: line.description || null,
          qty: line.qty ?? null,
          unitPrice: line.unit_price ?? null,
          taxCode: line.tax_code,
          taxRateText: line.tax_rate,
          amount: line.amount,
          accountCode: line.account_code,
          rawJson: jsonString(line),
        })),
      });
    }

    await tx.financeDocument.update({
      where: { id: input.documentId },
      data: {
        documentType: "SALES_RECEIVABLE",
        status: !businessConfirmed
          ? "REQUIRES_BUSINESS_CONFIRMATION"
          : assessment.syncDecision === "AUTO_SYNC"
            ? "APPROVED"
            : "PENDING_INTERNAL_REVIEW",
        currentStep: !businessConfirmed
          ? "confirm_customer_and_sql_object"
          : assessment.syncDecision === "AUTO_SYNC"
            ? "ready_for_auto_sync"
            : "awaiting_sync_confirmation",
        updatedAt: now,
      },
    });
  });

  return {
    ...customerMatch,
    assessment,
    businessConfirmed,
  };
}

export async function persistPurchasePayableExtraction(input: {
  workspaceId: string;
  documentId: string;
  extraction: FinanceExtractionResult;
  modelName: string;
}) {
  const profile = await prisma.financeCompanyProfile.findUnique({
    where: { workspaceId: input.workspaceId },
  });
  const supplierMatch = await matchPurchasePayableSupplier({
    workspaceId: input.workspaceId,
    extraction: input.extraction,
    profile,
  });
  const policy = await getWorkspaceAutomationPolicy(input.workspaceId);
  const duplicateDetected = Boolean(
    input.extraction.invoice_number &&
      input.extraction.invoice_date &&
      typeof input.extraction.total_amount === "number" &&
      (await prisma.financeDocumentHeader.findFirst({
        where: {
          documentId: { not: input.documentId },
          docNo: input.extraction.invoice_number,
          docDate: parseDate(input.extraction.invoice_date),
          totalAmount: input.extraction.total_amount,
          document: {
            workspaceId: input.workspaceId,
          },
        },
        select: { id: true },
      })),
  );
  const assessment = buildSyncDecisionAssessment({
    policy,
    extraction: input.extraction,
    selectedContact: supplierMatch.selectedContact,
    duplicateDetected,
    workspaceCompanyMatch: supplierMatch.workspaceCompanyMatch,
  });
  const businessConfirmed =
    Boolean(supplierMatch.selectedContact) &&
    supplierMatch.workspaceCompanyMatch !== "unknown";
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    await tx.financeDocumentExtraction.create({
      data: {
        documentId: input.documentId,
        ocrText: null,
        structuredJson: jsonString(input.extraction),
        confidenceScore: input.extraction.confidence_score,
        riskFlagsJson: jsonString(input.extraction.risk_flags),
        modelName: input.modelName,
        extractionVersion: "v1",
      },
    });

    await tx.financeDocumentHeader.upsert({
      where: { documentId: input.documentId },
      create: {
        documentId: input.documentId,
        partyContactId: supplierMatch.selectedContact?.id || null,
        docNo: input.extraction.invoice_number || null,
        docDate: parseDate(input.extraction.invoice_date),
        postDate: parseDate(input.extraction.invoice_date),
        taxDate: parseDate(input.extraction.invoice_date),
        currencyCode: input.extraction.currency_code || null,
        description: input.extraction.summary_description || null,
        paymentTermCode: supplierMatch.selectedContact?.paymentTermCode || null,
        taxCode: null,
        subtotalAmount: input.extraction.subtotal_amount ?? null,
        taxAmount: input.extraction.tax_amount ?? null,
        totalAmount: input.extraction.total_amount ?? null,
        resolvedSqlObjectType: "SUPPLIERINVOICE",
        businessDirection: "PURCHASE_PAYABLE",
        counterpartyRole: "SUPPLIER",
        businessConfirmationStatus: businessConfirmed ? "CONFIRMED" : "PENDING",
        businessConfirmedAt: businessConfirmed ? now : null,
        riskLevel: assessment.riskLevel,
        riskReasonsJson: jsonString(assessment.riskReasons),
        syncDecision: assessment.syncDecision,
        syncDecisionPolicySnapshotJson: jsonString(assessment.policySnapshot),
      },
      update: {
        partyContactId: supplierMatch.selectedContact?.id || null,
        docNo: input.extraction.invoice_number || null,
        docDate: parseDate(input.extraction.invoice_date),
        postDate: parseDate(input.extraction.invoice_date),
        taxDate: parseDate(input.extraction.invoice_date),
        currencyCode: input.extraction.currency_code || null,
        description: input.extraction.summary_description || null,
        paymentTermCode: supplierMatch.selectedContact?.paymentTermCode || null,
        subtotalAmount: input.extraction.subtotal_amount ?? null,
        taxAmount: input.extraction.tax_amount ?? null,
        totalAmount: input.extraction.total_amount ?? null,
        resolvedSqlObjectType: "SUPPLIERINVOICE",
        businessDirection: "PURCHASE_PAYABLE",
        counterpartyRole: "SUPPLIER",
        businessConfirmationStatus: businessConfirmed ? "CONFIRMED" : "PENDING",
        businessConfirmedByUserId: null,
        businessConfirmedAt: businessConfirmed ? now : null,
        riskLevel: assessment.riskLevel,
        riskReasonsJson: jsonString(assessment.riskReasons),
        syncDecision: assessment.syncDecision,
        syncDecisionPolicySnapshotJson: jsonString(assessment.policySnapshot),
        accountantConfirmedByUserId: null,
        accountantConfirmedAt: null,
        customerConfirmedByUserId: null,
        customerConfirmedAt: null,
        finalConfirmationMode:
          businessConfirmed && assessment.syncDecision === "AUTO_SYNC"
            ? "AUTO"
            : null,
      },
    });

    await tx.financeDocumentLineItem.deleteMany({
      where: { documentId: input.documentId },
    });

    if (input.extraction.line_items.length) {
      await tx.financeDocumentLineItem.createMany({
        data: input.extraction.line_items.map((line) => ({
          documentId: input.documentId,
          seq: line.seq,
          itemCode: line.item_code,
          description: line.description || null,
          qty: line.qty ?? null,
          unitPrice: line.unit_price ?? null,
          taxCode: line.tax_code,
          taxRateText: line.tax_rate,
          amount: line.amount,
          accountCode: line.account_code,
          rawJson: jsonString(line),
        })),
      });
    }

    await tx.financeDocument.update({
      where: { id: input.documentId },
      data: {
        documentType: "PURCHASE_INVOICE",
        status: !businessConfirmed
          ? "REQUIRES_BUSINESS_CONFIRMATION"
          : assessment.syncDecision === "AUTO_SYNC"
            ? "APPROVED"
            : "PENDING_INTERNAL_REVIEW",
        currentStep: !businessConfirmed
          ? "confirm_supplier_and_sql_object"
          : assessment.syncDecision === "AUTO_SYNC"
            ? "ready_for_auto_sync"
            : "awaiting_sync_confirmation",
        updatedAt: now,
      },
    });
  });

  return {
    ...supplierMatch,
    assessment,
    businessConfirmed,
  };
}

export async function updateSalesReceivableDocumentDraft(input: {
  workspaceId: string;
  documentId: string;
  payload: {
    partyContactId?: string | null;
    resolvedSqlObjectType?: "CUSTOMERINVOICE" | "SUPPLIERINVOICE" | null;
    docNo?: string | null;
    docDate?: string | null;
    currencyCode?: string | null;
    description?: string | null;
    subtotalAmount?: number | null;
    taxAmount?: number | null;
    totalAmount?: number | null;
    lineItems: Array<{
      id?: string;
      seq: number;
      itemCode?: string | null;
      description?: string | null;
      qty?: number | null;
      unitPrice?: number | null;
      amount?: number | null;
      taxCode?: string | null;
      taxRateText?: string | null;
      accountCode?: string | null;
    }>;
  };
}) {
  const normalizedResolvedSqlObjectType: "CUSTOMERINVOICE" | "SUPPLIERINVOICE" | null =
    normalizeEditableFinanceResolvedSqlObjectType(
      input.payload.resolvedSqlObjectType,
    );

  const existing = await prisma.financeDocument.findFirst({
    where: {
      id: input.documentId,
      workspaceId: input.workspaceId,
    },
    select: { id: true },
  });

  if (!existing) {
    throw new Error("Document not found in this workspace.");
  }

  await prisma.$transaction(async (tx) => {
    await tx.financeDocumentHeader.upsert({
      where: { documentId: input.documentId },
      create: {
        documentId: input.documentId,
        partyContactId: input.payload.partyContactId || null,
        resolvedSqlObjectType: normalizedResolvedSqlObjectType,
        docNo: input.payload.docNo || null,
        docDate: parseDate(input.payload.docDate),
        postDate: parseDate(input.payload.docDate),
        taxDate: parseDate(input.payload.docDate),
        currencyCode: input.payload.currencyCode || null,
        description: input.payload.description || null,
        subtotalAmount: input.payload.subtotalAmount ?? null,
        taxAmount: input.payload.taxAmount ?? null,
        totalAmount: input.payload.totalAmount ?? null,
      },
      update: {
        partyContactId: input.payload.partyContactId || null,
        ...(input.payload.resolvedSqlObjectType !== undefined
          ? {
              resolvedSqlObjectType: normalizedResolvedSqlObjectType,
            }
          : {}),
        docNo: input.payload.docNo || null,
        docDate: parseDate(input.payload.docDate),
        postDate: parseDate(input.payload.docDate),
        taxDate: parseDate(input.payload.docDate),
        currencyCode: input.payload.currencyCode || null,
        description: input.payload.description || null,
        subtotalAmount: input.payload.subtotalAmount ?? null,
        taxAmount: input.payload.taxAmount ?? null,
        totalAmount: input.payload.totalAmount ?? null,
      },
    });

    await tx.financeDocumentLineItem.deleteMany({
      where: { documentId: input.documentId },
    });

    if (input.payload.lineItems.length) {
      await tx.financeDocumentLineItem.createMany({
        data: input.payload.lineItems.map((line) => ({
          documentId: input.documentId,
          seq: line.seq,
          itemCode: line.itemCode || null,
          description: line.description || null,
          qty: line.qty ?? null,
          unitPrice: line.unitPrice ?? null,
          amount: line.amount ?? null,
          taxCode: line.taxCode || null,
          taxRateText: line.taxRateText || null,
          accountCode: line.accountCode || null,
          rawJson: jsonString(line),
        })),
      });
    }

    await tx.financeDocument.update({
      where: { id: input.documentId },
      data: {
        status: "DRAFT",
        currentStep: "draft_saved",
      },
    });
  });
}
