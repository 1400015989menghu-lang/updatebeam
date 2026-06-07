import { CustomerConfirmationClient } from "@/components/finance/customer-confirmation-client";
import { PublicShell } from "@/components/marketing/public-shell";
import { loadCustomerConfirmationPreview } from "@/lib/finance/customer-confirmation";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({
  title: "Customer Confirmation",
  description: "Review and confirm an AI-processed finance document.",
  path: "/finance/customer-confirm",
});

export const dynamic = "force-dynamic";

function decimalString(value: unknown) {
  if (value === null || value === undefined) {
    return null;
  }

  return String(value);
}

function parseJsonArray(value: string | null | undefined) {
  if (!value) {
    return [] as string[];
  }

  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

export default async function FinanceCustomerConfirmPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  const task = token ? await loadCustomerConfirmationPreview(token) : null;

  return (
    <PublicShell>
      <section className="mx-auto flex max-w-4xl justify-center px-6 py-24">
        <CustomerConfirmationClient
          token={token || ""}
          taskStatus={task?.status || null}
          preview={
            task
              ? {
                  workspaceName: task.document.workspace.name,
                  sourceFileName: task.document.sourceFileName,
                  documentType: task.document.documentType,
                  docNo: task.document.header?.docNo || null,
                  docDate: task.document.header?.docDate
                    ? task.document.header.docDate.toISOString().slice(0, 10)
                    : null,
                  description: task.document.header?.description || null,
                  currencyCode: task.document.header?.currencyCode || null,
                  totalAmount: decimalString(task.document.header?.totalAmount),
                  counterpartyName: task.document.header?.partyContact?.name || null,
                  counterpartyCode: task.document.header?.partyContact?.code || null,
                  status: task.document.status,
                  riskLevel: task.document.header?.riskLevel || null,
                  syncDecision: task.document.header?.syncDecision || null,
                  confidenceScore:
                    task.document.extractions[0]?.confidenceScore ?? null,
                  riskReasons: parseJsonArray(
                    task.document.header?.riskReasonsJson,
                  ),
                  lineItems: task.document.lineItems.map((line) => ({
                    seq: line.seq,
                    itemCode: line.itemCode || null,
                    description: line.description || null,
                    qty: decimalString(line.qty),
                    unitPrice: decimalString(line.unitPrice),
                    amount: decimalString(line.amount),
                    taxCode: line.taxCode || null,
                  })),
                }
              : null
          }
        />
      </section>
    </PublicShell>
  );
}
