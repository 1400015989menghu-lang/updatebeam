import { FINANCE_DOCUMENT_STATUS_LABELS } from "@/lib/finance/status";

type DocumentReviewFormProps = {
  mode:
    | "sales_receivable"
    | "sales_receipt"
    | "sales_adjustment"
    | "purchase_invoice"
    | "purchase_payment"
    | "general_journal"
    | "unknown";
};

const MODE_LABELS: Record<DocumentReviewFormProps["mode"], string> = {
  sales_receivable: "Sales invoice",
  sales_receipt: "Sales receipt",
  sales_adjustment: "Sales adjustment",
  purchase_invoice: "Purchase invoice",
  purchase_payment: "Purchase payment",
  general_journal: "General journal",
  unknown: "Unclassified document",
};

export function DocumentReviewForm({ mode }: DocumentReviewFormProps) {
  const modeLabel = MODE_LABELS[mode] || "Document";

  return (
    <div className="grid gap-5 xl:grid-cols-[280px_1fr_380px]">
      <aside className="rounded-lg border border-border bg-card p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-foreground">Task state</h2>
        <p className="mt-1 text-[12.5px] text-muted-foreground">
          Each document moves through these stages from upload to posting.
        </p>
        <ol className="mt-3 space-y-2">
          {Object.entries(FINANCE_DOCUMENT_STATUS_LABELS).map(([key, label]) => (
            <li
              key={key}
              className="rounded-md border border-border bg-muted/40 px-3 py-2.5 text-sm text-foreground"
            >
              {label}
            </li>
          ))}
        </ol>
      </aside>

      <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
        <p className="text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">
          Source document
        </p>
        <h2 className="mt-1 text-xl font-semibold tracking-tight text-foreground">
          {modeLabel} review
        </h2>
        <div className="mt-4 flex min-h-[360px] items-center justify-center rounded-md border border-dashed border-border bg-muted/40 px-4 text-center text-sm text-muted-foreground">
          The document preview and page viewer will appear here.
        </div>
      </section>

      <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-foreground">
          Structured result
        </h2>
        <div className="mt-3 space-y-3">
          <div className="rounded-md border border-warn/40 bg-warn-soft p-4 text-sm text-warn">
            <div className="font-semibold">Business confirmation gate</div>
            <p className="mt-1.5 leading-6">
              When the company, target accounting object, or counterparty role
              cannot be determined automatically, the document stops here until
              someone confirms the intended flow.
            </p>
          </div>
          <div className="rounded-md border border-border bg-muted/40 p-4 text-sm text-muted-foreground">
            <div className="font-semibold text-foreground">
              This panel will hold
            </div>
            <ul className="mt-2 space-y-1.5">
              <li>Matched company for this workspace</li>
              <li>Suggested accounting object and business direction</li>
              <li>Matched customer or supplier record</li>
              <li>Editable document header and line items</li>
              <li>Risk flags and a confidence summary</li>
            </ul>
          </div>
          <div className="rounded-md border border-border bg-card p-4 text-sm text-foreground">
            <div className="font-semibold">Manual confirmation fields</div>
            <div className="mt-3 grid gap-2.5 md:grid-cols-2">
              <div className="rounded-md border border-border bg-muted/40 px-3 py-2.5">
                Target accounting object
              </div>
              <div className="rounded-md border border-border bg-muted/40 px-3 py-2.5">
                Counterparty role
              </div>
              <div className="rounded-md border border-border bg-muted/40 px-3 py-2.5 md:col-span-2">
                Selected customer or supplier record
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
