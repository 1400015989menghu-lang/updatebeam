export const FINANCE_DOCUMENT_TYPE_OPTIONS = [
  {
    value: "sales_receivable",
    label: "Sales receivable",
    description:
      "Recognize a sales-side financial document and default it to SQL customerinvoice.",
  },
  {
    value: "sales_receipt",
    label: "Sales receipt",
    description:
      "Recognize a receipt-side financial document and route it to customerpayment or receiptvoucher.",
  },
  {
    value: "sales_adjustment",
    label: "Sales adjustment",
    description:
      "Recognize a sales-side credit/debit adjustment and route it to customercreditnote or customerdebitnote.",
  },
  {
    value: "purchase_invoice",
    label: "Purchase invoice",
    description:
      "Recognize a purchase-side invoice and default it to SQL supplierinvoice.",
  },
  {
    value: "purchase_payment",
    label: "Purchase payment",
    description:
      "Recognize a supplier payment or payment voucher and route it to supplierpayment or paymentvoucher.",
  },
  {
    value: "general_journal",
    label: "General journal",
    description:
      "Recognize a document that needs pure journalentry treatment instead of a business document payload.",
  },
  {
    value: "unknown",
    label: "Needs classification",
    description:
      "The system cannot yet determine the correct financial document family.",
  },
] as const;

export type FinanceDocumentKind =
  (typeof FINANCE_DOCUMENT_TYPE_OPTIONS)[number]["value"];

export const FINANCE_CONTACT_TYPE_OPTIONS = [
  {
    value: "customer",
    label: "Customer",
  },
  {
    value: "supplier",
    label: "Supplier",
  },
  {
    value: "both",
    label: "Dual-role entity",
  },
] as const;

export type FinanceContactType =
  (typeof FINANCE_CONTACT_TYPE_OPTIONS)[number]["value"];

export const FINANCE_REVIEW_MODE_OPTIONS = [
  {
    value: "internal",
    label: "Internal review",
  },
  {
    value: "customer",
    label: "Customer confirmation",
  },
] as const;

export type FinanceReviewMode =
  (typeof FINANCE_REVIEW_MODE_OPTIONS)[number]["value"];

export const FINANCE_SQL_OBJECT_OPTIONS = [
  { value: "customerinvoice", label: "Customer Invoice" },
  { value: "customerpayment", label: "Customer Payment" },
  { value: "customercreditnote", label: "Customer Credit Note" },
  { value: "customerdebitnote", label: "Customer Debit Note" },
  { value: "receiptvoucher", label: "Receipt Voucher" },
  { value: "purchaseinvoice", label: "Purchase Invoice" },
  { value: "supplierinvoice", label: "Supplier Invoice" },
  { value: "supplierpayment", label: "Supplier Payment" },
  { value: "paymentvoucher", label: "Payment Voucher" },
  { value: "journalentry", label: "Journal Entry" },
] as const;

export type FinanceResolvedSqlObjectType =
  (typeof FINANCE_SQL_OBJECT_OPTIONS)[number]["value"];

export const FINANCE_MASTER_SOURCE_OPTIONS = [
  { value: "customer", label: "Customers" },
  { value: "supplier", label: "Suppliers" },
  { value: "stockitem", label: "Stock items" },
  { value: "tax", label: "Tax codes" },
  { value: "terms", label: "Payment terms" },
] as const;

export type FinanceMasterSourceType =
  (typeof FINANCE_MASTER_SOURCE_OPTIONS)[number]["value"];
