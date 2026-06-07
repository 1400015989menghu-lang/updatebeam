import type { FinanceDocumentKind } from "@/lib/finance/types";

export const FINANCE_DOCUMENT_STATUS_LABELS = {
  uploaded: "Uploaded",
  extracting: "Extracting",
  draft: "Draft",
  pending_internal_review: "Pending internal review",
  pending_customer_confirmation: "Pending customer confirmation",
  requires_business_confirmation: "Needs business confirmation",
  approved: "Approved",
  syncing: "Syncing to SQL",
  synced: "Synced",
  sync_failed: "Sync failed",
  rejected: "Rejected",
} as const;

export type FinanceDocumentStatus =
  keyof typeof FINANCE_DOCUMENT_STATUS_LABELS;

export const FINANCE_SYNC_STATUS_LABELS = {
  draft: "Draft",
  pending: "Pending",
  synced: "Synced",
  failed: "Failed",
} as const;

export type FinanceSyncStatus = keyof typeof FINANCE_SYNC_STATUS_LABELS;

export function canSyncDocumentStatus(status: FinanceDocumentStatus) {
  return status === "approved" || status === "sync_failed";
}

export function canRequestCustomerConfirmation(status: FinanceDocumentStatus) {
  return (
    status === "draft" ||
    status === "pending_internal_review" ||
    status === "requires_business_confirmation"
  );
}

export function financeDocumentTypeLabel(kind: FinanceDocumentKind) {
  switch (kind) {
    case "sales_receivable":
      return "Sales receivable";
    case "sales_receipt":
      return "Sales receipt";
    case "sales_adjustment":
      return "Sales adjustment";
    case "purchase_invoice":
      return "Purchase invoice";
    case "purchase_payment":
      return "Purchase payment";
    case "general_journal":
      return "General journal";
    default:
      return "Needs classification";
  }
}
