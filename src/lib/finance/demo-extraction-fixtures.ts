export type DemoFinanceExtractionLine = {
  seq: number;
  item_code: string | null;
  description: string;
  qty: number | null;
  unit_price: number | null;
  amount: number;
  tax_code: string | null;
  tax_rate: string | null;
  account_code: string | null;
};

export type DemoFinanceExtractionResult = {
  workspace_company_match: "seller" | "buyer" | "unknown";
  seller_name: string | null;
  seller_tax_no: string | null;
  buyer_name: string | null;
  buyer_tax_no: string | null;
  invoice_number: string | null;
  invoice_date: string | null;
  due_date: string | null;
  currency_code: string | null;
  summary_description: string | null;
  subtotal_amount: number | null;
  tax_amount: number | null;
  total_amount: number | null;
  suggested_customer_name: string | null;
  suggested_sql_object: "customerinvoice" | "supplierinvoice" | "unknown";
  risk_flags: string[];
  confidence_score: number;
  line_items: DemoFinanceExtractionLine[];
};

const DEMO_EXTRACTION_FIXTURES: Record<string, DemoFinanceExtractionResult> = {
  "scenario-a-normal-sales-awaiting-accountant.pdf": {
    workspace_company_match: "seller",
    seller_name: "OpenClaw Trading Sdn Bhd",
    seller_tax_no: null,
    buyer_name: "Acme Hotel Kuala Lumpur",
    buyer_tax_no: null,
    invoice_number: "SI-DEMO-001",
    invoice_date: "2026-05-30",
    due_date: "2026-06-29",
    currency_code: "MYR",
    summary_description: "May room service invoice",
    subtotal_amount: 1207.55,
    tax_amount: 72.45,
    total_amount: 1280,
    suggested_customer_name: "Acme Hotel Kuala Lumpur",
    suggested_sql_object: "customerinvoice",
    risk_flags: [],
    confidence_score: 0.96,
    line_items: [
      {
        seq: 1,
        item_code: "ISCT",
        description: "Room service May 2026",
        qty: 1,
        unit_price: 1207.55,
        amount: 1207.55,
        tax_code: "SR",
        tax_rate: "6",
        account_code: "400-0000",
      },
    ],
  },
  "scenario-c-purchase-awaiting-business-confirmation.pdf": {
    workspace_company_match: "buyer",
    seller_name: "Best Supplies Manufacturing",
    seller_tax_no: null,
    buyer_name: "OpenClaw Trading Sdn Bhd",
    buyer_tax_no: null,
    invoice_number: "PI-DEMO-001",
    invoice_date: "2026-05-31",
    due_date: "2026-06-30",
    currency_code: "MYR",
    summary_description: "Awaiting supplier mapping",
    subtotal_amount: 1132.08,
    tax_amount: 67.92,
    total_amount: 1200,
    suggested_customer_name: "Best Supplies Manufacturing",
    suggested_sql_object: "supplierinvoice",
    risk_flags: [],
    confidence_score: 0.93,
    line_items: [
      {
        seq: 1,
        item_code: "PAPER-A4",
        description: "Awaiting supplier mapping",
        qty: 10,
        unit_price: 113.208,
        amount: 1132.08,
        tax_code: "SR",
        tax_rate: "6",
        account_code: "500-1000",
      },
    ],
  },
};

export function loadDemoExtractionFixture(
  filename: string,
): DemoFinanceExtractionResult | null {
  return DEMO_EXTRACTION_FIXTURES[filename] || null;
}
