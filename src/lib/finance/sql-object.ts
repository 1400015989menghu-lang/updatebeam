export type FinanceResolvedSqlObjectType =
  | "CUSTOMERINVOICE"
  // Legacy alias kept for backward compatibility with older payloads.
  | "PURCHASEINVOICE"
  | "SUPPLIERINVOICE"
  | "CUSTOMERPAYMENT"
  | "CUSTOMERCREDITNOTE"
  | "CUSTOMERDEBITNOTE"
  | "RECEIPTVOUCHER"
  | "SUPPLIERPAYMENT"
  | "PAYMENTVOUCHER"
  | "JOURNALENTRY";

export const ACTIVE_PURCHASE_SIDE_SQL_OBJECT = "SUPPLIERINVOICE" as const;

// Historical sync jobs may still be stored under PURCHASEINVOICE.
export const LEGACY_COMPAT_PURCHASE_SIDE_SQL_ENTITY_TYPES = [
  "PURCHASEINVOICE",
  ACTIVE_PURCHASE_SIDE_SQL_OBJECT,
] as const;

export const DOCUMENT_SYNC_SQL_ENTITY_TYPES = [
  "CUSTOMERINVOICE",
  ...LEGACY_COMPAT_PURCHASE_SIDE_SQL_ENTITY_TYPES,
] as const;

export function normalizeFinanceResolvedSqlObjectType(
  value: FinanceResolvedSqlObjectType | string | null | undefined,
): FinanceResolvedSqlObjectType | null {
  if (value === "PURCHASEINVOICE") {
    return "SUPPLIERINVOICE";
  }

  if (
    value === "CUSTOMERINVOICE" ||
    value === "SUPPLIERINVOICE" ||
    value === "CUSTOMERPAYMENT" ||
    value === "CUSTOMERCREDITNOTE" ||
    value === "CUSTOMERDEBITNOTE" ||
    value === "RECEIPTVOUCHER" ||
    value === "SUPPLIERPAYMENT" ||
    value === "PAYMENTVOUCHER" ||
    value === "JOURNALENTRY"
  ) {
    return value;
  }

  return null;
}

export function isPurchaseSideResolvedSqlObjectType(
  value: FinanceResolvedSqlObjectType | string | null | undefined,
) {
  return (
    normalizeFinanceResolvedSqlObjectType(value) === "SUPPLIERINVOICE"
  );
}

export function normalizeEditableFinanceResolvedSqlObjectType(
  value: FinanceResolvedSqlObjectType | string | null | undefined,
): "CUSTOMERINVOICE" | "SUPPLIERINVOICE" | null {
  const normalized = normalizeFinanceResolvedSqlObjectType(value);

  if (
    normalized === "CUSTOMERINVOICE" ||
    normalized === "SUPPLIERINVOICE"
  ) {
    return normalized;
  }

  return null;
}

export function parseFinanceResolvedSqlObjectType(
  value: string | null | undefined,
): FinanceResolvedSqlObjectType | null {
  return normalizeFinanceResolvedSqlObjectType(value);
}

export function parseEditableFinanceResolvedSqlObjectType(
  value: string | null | undefined,
): "CUSTOMERINVOICE" | "SUPPLIERINVOICE" | null {
  return normalizeEditableFinanceResolvedSqlObjectType(value);
}
