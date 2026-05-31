import Link from "next/link";

import { DocumentUploadForm } from "@/components/finance/document-upload-form";
import { getWorkspaceAutomationPolicy } from "@/lib/finance/automation-policy";
import { prisma } from "@/lib/prisma";
import { requireWorkspaceAccess } from "@/lib/workspaces";

function formatAmount(value: unknown) {
  if (value === null || value === undefined) {
    return null;
  }
  const amount = Number(value);
  if (!Number.isFinite(amount)) {
    return String(value);
  }
  return amount.toLocaleString("en-MY", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function lastSyncStatusLabel(value: string | null | undefined) {
  switch (value) {
    case "SUCCEEDED":
      return "Synced";
    case "RUNNING":
      return "Syncing";
    case "FAILED":
      return "Sync failed";
    default:
      return "Not run yet";
  }
}

export default async function FinanceLaunchpadPage({
  params,
}: {
  params: Promise<{ workspaceSlug: string }>;
}) {
  const { workspaceSlug } = await params;
  await requireWorkspaceAccess({
    workspaceSlug,
    callbackUrl: `/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance`,
  });
  const financeBase = `/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance`;
  const settingsBase = `/app/workspaces/${encodeURIComponent(workspaceSlug)}/settings`;

  const workspace = await prisma.workspace.findUnique({
    where: { slug: workspaceSlug },
    select: {
      id: true,
      financeDocuments: {
        select: {
          id: true,
          documentType: true,
          status: true,
          createdAt: true,
        },
      },
      financeContacts: { where: { active: true }, select: { id: true } },
      financeStockItems: { where: { active: true }, select: { id: true } },
      financeTaxCodes: { where: { active: true }, select: { id: true } },
      financeTerms: { where: { active: true }, select: { id: true } },
      financeSqlConnection: {
        select: { syncEnabled: true, lastSyncStatus: true },
      },
      financeAiChatSessions: { select: { id: true } },
    },
  });
  const policy = workspace
    ? await getWorkspaceAutomationPolicy(workspace.id)
    : null;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const allDocuments = workspace?.financeDocuments || [];
  const countByStatus = (status: string) =>
    allDocuments.filter((item) => item.status === status).length;

  const newDocuments = allDocuments.filter((item) => item.createdAt >= today).length;
  const pendingBusiness = countByStatus("REQUIRES_BUSINESS_CONFIRMATION");
  const pendingAccountant = countByStatus("PENDING_INTERNAL_REVIEW");
  const pendingCustomer = countByStatus("PENDING_CUSTOMER_CONFIRMATION");
  const readyToSync = countByStatus("APPROVED");
  const syncedCount = countByStatus("SYNCED");
  const syncFailures = countByStatus("SYNC_FAILED");

  const salesDocuments = allDocuments.filter(
    (item) => item.documentType !== "PURCHASE_INVOICE",
  );
  const purchaseDocuments = allDocuments.filter(
    (item) => item.documentType === "PURCHASE_INVOICE",
  );
  const confirmationStatuses = [
    "REQUIRES_BUSINESS_CONFIRMATION",
    "PENDING_INTERNAL_REVIEW",
    "PENDING_CUSTOMER_CONFIRMATION",
    "APPROVED",
  ];
  const salesPending = salesDocuments.filter((item) =>
    confirmationStatuses.includes(item.status),
  ).length;
  const purchasePending = purchaseDocuments.filter((item) =>
    confirmationStatuses.includes(item.status),
  ).length;

  const contactsCount = workspace?.financeContacts.length || 0;
  const stockItemsCount = workspace?.financeStockItems.length || 0;
  const taxCodesCount = workspace?.financeTaxCodes.length || 0;
  const termsCount = workspace?.financeTerms.length || 0;
  const syncEnabled = workspace?.financeSqlConnection?.syncEnabled || false;
  const masterSyncStatus = syncEnabled
    ? lastSyncStatusLabel(workspace?.financeSqlConnection?.lastSyncStatus)
    : "Off";
  const aiSessions = workspace?.financeAiChatSessions.length || 0;

  const normalRule = policy?.normalRequiresAccountantConfirmation
    ? "Accountant confirmation required"
    : "Auto-sync";
  const highRiskRule = !policy?.highRiskRequiresConfirmation
    ? "Auto-sync"
    : policy?.highRiskConfirmationMode === "ACCOUNTANT_ONLY"
      ? "Accountant only"
      : "Accountant or customer";

  const kpis = [
    {
      label: "New documents today",
      value: newDocuments,
      accent: "var(--accent-blue)",
    },
    {
      label: "Pending business assignment",
      value: pendingBusiness,
      accent: "var(--warn)",
    },
    {
      label: "Pending accountant confirmation",
      value: pendingAccountant,
      accent: "var(--warn)",
    },
    { label: "Synced", value: syncedCount, accent: "var(--ok)" },
    { label: "Sync failed", value: syncFailures, accent: "var(--danger)" },
  ];

  const queues = [
    {
      label: "Pending business assignment",
      hint: "Confirm the counterparty and sales / purchase direction.",
      count: pendingBusiness,
      tone: "warn",
      status: "Action needed",
      href: `${financeBase}/reviews?tab=business`,
    },
    {
      label: "Pending accountant confirmation",
      hint: "Documents waiting for an internal accountant to confirm.",
      count: pendingAccountant,
      tone: "warn",
      status: "Action needed",
      href: `${financeBase}/reviews?tab=internal`,
    },
    {
      label: "Pending customer confirmation",
      hint: "Confirmation requested; awaiting the customer's reply.",
      count: pendingCustomer,
      tone: "info",
      status: "Awaiting reply",
      href: `${financeBase}/reviews?tab=customer`,
    },
    {
      label: "Confirmed, ready to sync",
      hint: "Confirmation complete; next step is posting to SQL.",
      count: readyToSync,
      tone: "accent",
      status: "Ready",
      href: `${financeBase}/reviews?tab=approved`,
    },
    {
      label: "Sync failed",
      hint: "Posting to SQL failed. Open sync jobs to repair and retry.",
      count: syncFailures,
      tone: "danger",
      status: "Repair",
      href: `${financeBase}/sync-jobs?status=failed`,
    },
  ];

  const toneBadge: Record<string, string> = {
    warn: "bg-warn-soft text-warn",
    info: "bg-info-soft text-info",
    accent: "bg-accent text-accent-foreground",
    danger: "bg-danger-soft text-danger",
  };

  const scenarios = [
    {
      title: "Sales → customer invoice",
      detail: `${salesDocuments.length} total · ${salesPending} pending`,
      action: "View playbook",
      href: `${financeBase}/scenarios/sales`,
    },
    {
      title: "Purchase → supplier invoice",
      detail: `${purchaseDocuments.length} total · ${purchasePending} pending`,
      action: "View playbook",
      href: `${financeBase}/scenarios/purchase`,
    },
    {
      title: "AI finance Q&A",
      detail: `${aiSessions} session${aiSessions === 1 ? "" : "s"}`,
      action: "Open",
      href: `${financeBase}/ai`,
    },
  ];

  const masterData = [
    { label: "Contacts", value: contactsCount },
    { label: "Stock items", value: stockItemsCount },
    { label: "Tax codes", value: taxCodesCount },
    { label: "Payment terms", value: termsCount },
  ];

  return (
    <div className="space-y-5">
      {/* Action row */}
      <div className="flex flex-wrap justify-end gap-2">
        <Link
          href={`${financeBase}/blueprint`}
          className="inline-flex h-9 items-center rounded-md border border-input bg-card px-3 text-[13px] font-medium text-foreground transition hover:bg-muted"
        >
          System blueprint
        </Link>
        <Link
          href={`${financeBase}/delivery`}
          className="inline-flex h-9 items-center rounded-md border border-input bg-card px-3 text-[13px] font-medium text-foreground transition hover:bg-muted"
        >
          Delivery centre
        </Link>
        <Link
          href={`${financeBase}/ai`}
          className="inline-flex h-9 items-center rounded-md bg-primary px-3 text-[13px] font-medium text-primary-foreground transition hover:bg-primary/90"
        >
          Open AI workbench
        </Link>
      </div>

      {/* KPI row */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {kpis.map((kpi) => (
          <div
            key={kpi.label}
            className="flex flex-col rounded-lg border border-border bg-card p-4 shadow-sm"
            style={{ borderLeft: `3px solid ${kpi.accent}` }}
          >
            <div className="text-[12.5px] font-medium leading-snug text-muted-foreground">
              {kpi.label}
            </div>
            <div className="mt-auto pt-2.5 text-[22px] font-semibold tabular-nums text-foreground">
              {kpi.value}
            </div>
          </div>
        ))}
      </div>

      {/* Split: queues + scenarios | upload + master data + policy */}
      <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
        {/* LEFT */}
        <div className="space-y-5">
          <section className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
            <div className="flex items-center justify-between border-b border-border px-5 py-3">
              <h2 className="text-sm font-semibold text-foreground">
                Daily operation queues
              </h2>
              <Link
                href={`${financeBase}/reviews?tab=open`}
                className="text-[13px] font-medium text-primary hover:underline"
              >
                Open confirmation queue
              </Link>
            </div>
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-muted text-left text-[12px] uppercase tracking-[0.04em] text-muted-foreground">
                  <th className="px-5 py-2.5 font-semibold">Queue</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Items</th>
                  <th className="px-3 py-2.5 font-semibold">Status</th>
                  <th className="px-5 py-2.5" />
                </tr>
              </thead>
              <tbody>
                {queues.map((queue) => (
                  <tr
                    key={queue.label}
                    className="border-t border-border hover:bg-muted/50"
                  >
                    <td className="px-5 py-3">
                      <div className="font-medium text-foreground">
                        {queue.label}
                      </div>
                      <div className="mt-0.5 text-[12.5px] text-muted-foreground">
                        {queue.hint}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right text-base font-semibold tabular-nums text-foreground">
                      {queue.count}
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${toneBadge[queue.tone]}`}
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-current" />
                        {queue.status}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <Link
                        href={queue.href}
                        className="text-[13px] font-medium text-primary hover:underline"
                      >
                        Enter
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-foreground">Scenarios</h2>
            <p className="mt-1 text-[12.5px] text-muted-foreground">
              Guided playbooks mapping each document type to its SQL accounting object.
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              {scenarios.map((scenario) => (
                <Link
                  key={scenario.title}
                  href={scenario.href}
                  className="flex flex-col justify-between gap-3 rounded-md border border-border bg-muted/40 p-4 transition hover:border-accent-border hover:bg-card"
                >
                  <div>
                    <div className="text-[13px] font-semibold text-foreground">
                      {scenario.title}
                    </div>
                    <div className="mt-1 text-[12px] tabular-nums text-muted-foreground">
                      {scenario.detail}
                    </div>
                  </div>
                  <div className="text-[12px] font-semibold text-primary">
                    {scenario.action}
                  </div>
                </Link>
              ))}
            </div>
          </section>
        </div>

        {/* RIGHT */}
        <div className="space-y-5">
          <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-foreground">
              Upload document
            </h2>
            <div className="mt-3 space-y-3">
              <DocumentUploadForm
                workspaceSlug={workspaceSlug}
                autoExtract
                redirectPath={`${financeBase}/ai`}
                title="Sales document"
                description="Customer invoice route. Enters the sales confirmation flow after upload."
                submitLabel="Upload sales document"
                defaultDocumentType="SALES_RECEIVABLE"
                lockDocumentType
              />
              <DocumentUploadForm
                workspaceSlug={workspaceSlug}
                autoExtract
                redirectPath={`${financeBase}/ai`}
                title="Purchase document"
                description="Supplier invoice route. Enters the purchase confirmation flow after upload."
                submitLabel="Upload purchase document"
                defaultDocumentType="PURCHASE_INVOICE"
                lockDocumentType
              />
            </div>
          </section>

          <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-foreground">
                Master data
              </h2>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${
                  masterSyncStatus === "Synced"
                    ? "bg-ok-soft text-ok"
                    : masterSyncStatus === "Sync failed"
                      ? "bg-danger-soft text-danger"
                      : "bg-secondary text-muted-foreground"
                }`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-current" />
                {masterSyncStatus}
              </span>
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-3">
              {masterData.map((item) => (
                <div
                  key={item.label}
                  className="rounded-md border border-border bg-muted/40 px-3 py-2.5"
                >
                  <dt className="text-[12px] text-muted-foreground">
                    {item.label}
                  </dt>
                  <dd className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">
                    {item.value}
                  </dd>
                </div>
              ))}
            </dl>
            <Link
              href={`${financeBase}/contacts`}
              className="mt-3 inline-flex text-[13px] font-medium text-primary hover:underline"
            >
              Open master data
            </Link>
          </section>

          <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-foreground">
              Automation policy
            </h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Normal documents</dt>
                <dd className="font-medium text-foreground">{normalRule}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">High-risk documents</dt>
                <dd className="font-medium text-foreground">{highRiskRule}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">High-amount threshold</dt>
                <dd className="font-medium tabular-nums text-foreground">
                  RM {formatAmount(policy?.highAmountThreshold ?? 5000)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Low-confidence threshold</dt>
                <dd className="font-medium tabular-nums text-foreground">
                  {(policy?.lowConfidenceThreshold ?? 0.75).toFixed(2)}
                </dd>
              </div>
            </dl>
            <Link
              href={`${settingsBase}#finance-policy-settings`}
              className="mt-3 inline-flex text-[13px] font-medium text-primary hover:underline"
            >
              Adjust policy
            </Link>
          </section>
        </div>
      </div>
    </div>
  );
}
