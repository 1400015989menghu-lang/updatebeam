import type {
  FinanceDocumentStatus,
  FinanceDocumentType,
  Prisma,
} from "@prisma/client";
import Link from "next/link";

import { DocumentUploadForm } from "@/components/finance/document-upload-form";
import { PaginatedTable } from "@/components/ui/pagination";
import { prisma } from "@/lib/prisma";
import { requireWorkspaceAccess } from "@/lib/workspaces";

type BadgeTone = "soft" | "info" | "warn" | "ok" | "danger" | "accent";

const BADGE_TONE_CLASS: Record<BadgeTone, string> = {
  soft: "bg-secondary text-muted-foreground",
  info: "bg-info-soft text-info",
  warn: "bg-warn-soft text-warn",
  ok: "bg-ok-soft text-ok",
  danger: "bg-danger-soft text-danger",
  accent: "bg-accent text-accent-foreground",
};

const DOCUMENT_STATUS_META: Record<
  string,
  { label: string; tone: BadgeTone }
> = {
  UPLOADED: { label: "Uploaded", tone: "soft" },
  EXTRACTING: { label: "Extracting", tone: "info" },
  DRAFT: { label: "Draft", tone: "soft" },
  REQUIRES_BUSINESS_CONFIRMATION: {
    label: "Pending business assignment",
    tone: "warn",
  },
  PENDING_INTERNAL_REVIEW: {
    label: "Pending accountant confirmation",
    tone: "warn",
  },
  PENDING_CUSTOMER_CONFIRMATION: {
    label: "Awaiting customer reply",
    tone: "info",
  },
  APPROVED: { label: "Approved", tone: "accent" },
  SYNCING: { label: "Syncing", tone: "info" },
  SYNCED: { label: "Synced", tone: "ok" },
  SYNC_FAILED: { label: "Sync failed", tone: "danger" },
  REJECTED: { label: "Rejected", tone: "danger" },
};

const DOCUMENT_TYPE_LABEL: Record<string, string> = {
  SALES_RECEIVABLE: "Sales invoice",
  SALES_RECEIPT: "Sales receipt",
  SALES_ADJUSTMENT: "Sales adjustment",
  PURCHASE_INVOICE: "Purchase invoice",
  PURCHASE_PAYMENT: "Purchase payment",
  GENERAL_JOURNAL: "General journal",
  UNKNOWN: "Unknown",
};

const SQL_OBJECT_LABEL: Record<string, string> = {
  CUSTOMERINVOICE: "Customer Invoice",
  SUPPLIERINVOICE: "Supplier Invoice",
  PURCHASEINVOICE: "Purchase Invoice",
};

function statusMeta(status: string) {
  return (
    DOCUMENT_STATUS_META[status] || {
      label: humanize(status),
      tone: "soft" as BadgeTone,
    }
  );
}

function humanize(value: string) {
  if (!value) {
    return "";
  }
  const lower = value.toLowerCase().replace(/_/g, " ");
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

function sqlObjectLabel(value: string | null | undefined) {
  if (!value) {
    return "—";
  }
  return SQL_OBJECT_LABEL[value] || humanize(value);
}

function formatDateTime(value: Date) {
  return value.toISOString().slice(0, 16).replace("T", " ");
}

function formatTotal(value: unknown, currencyCode: string | null | undefined) {
  if (value === null || value === undefined) {
    return "—";
  }
  const amount = Number(value);
  if (!Number.isFinite(amount)) {
    return "—";
  }
  const prefix = currencyCode ? `${currencyCode} ` : "RM ";
  return `${prefix}${amount.toLocaleString("en-MY", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function confidenceLabel(value: number | null | undefined) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "—";
  }
  return `${Math.round(value <= 1 ? value * 100 : value)}%`;
}

function parseDateBoundary(value: string | undefined, endOfDay = false) {
  if (!value) {
    return null;
  }
  const date = new Date(`${value}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}`);
  return Number.isNaN(date.getTime()) ? null : date;
}

const salesDocumentTypes: FinanceDocumentType[] = [
  "SALES_RECEIVABLE",
  "SALES_RECEIPT",
  "SALES_ADJUSTMENT",
];

const purchaseDocumentTypes: FinanceDocumentType[] = [
  "PURCHASE_INVOICE",
  "PURCHASE_PAYMENT",
];

const pendingStatuses: FinanceDocumentStatus[] = [
  "REQUIRES_BUSINESS_CONFIRMATION",
  "PENDING_INTERNAL_REVIEW",
  "PENDING_CUSTOMER_CONFIRMATION",
  "APPROVED",
];

export default async function FinanceDocumentsPage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceSlug: string }>;
  searchParams?: Promise<{
    q?: string;
    from?: string;
    to?: string;
    type?: string;
    status?: string;
  }>;
}) {
  const { workspaceSlug } = await params;
  const resolved = (await searchParams) || {};
  const q = (resolved.q || "").trim();
  const from = resolved.from || "";
  const to = resolved.to || "";
  const access = await requireWorkspaceAccess({
    workspaceSlug,
    callbackUrl: `/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance/documents`,
  });
  const type = resolved.type || "all";
  const status = resolved.status || "all";
  const andFilters: Prisma.FinanceDocumentWhereInput[] = [];
  const where: Prisma.FinanceDocumentWhereInput = {
    workspaceId: access.workspaceId,
  };

  if (type === "sales") {
    where.documentType = { in: salesDocumentTypes };
  } else if (type === "purchase") {
    where.documentType = { in: purchaseDocumentTypes };
  }

  if (status === "pending") {
    where.status = { in: pendingStatuses };
  } else if (status === "synced") {
    where.status = "SYNCED";
  } else if (status === "failed") {
    where.status = "SYNC_FAILED";
  }

  if (q) {
    andFilters.push({
      OR: [
        { sourceFileName: { contains: q } },
        {
          header: {
            is: {
              OR: [
                { docNo: { contains: q } },
                { description: { contains: q } },
                { partyContact: { is: { code: { contains: q } } } },
                { partyContact: { is: { name: { contains: q } } } },
              ],
            },
          },
        },
      ],
    });
  }

  const fromDate = parseDateBoundary(from);
  const toDate = parseDateBoundary(to, true);
  if (fromDate || toDate) {
    andFilters.push({
      header: {
        is: {
          docDate: {
            ...(fromDate ? { gte: fromDate } : {}),
            ...(toDate ? { lte: toDate } : {}),
          },
        },
      },
    });
  }

  if (andFilters.length) {
    where.AND = andFilters;
  }

  const documents = await prisma.financeDocument.findMany({
    where,
    orderBy: { updatedAt: "desc" },
    take: 20,
    include: {
      header: {
        include: {
          partyContact: {
            select: {
              code: true,
              name: true,
            },
          },
        },
      },
      extractions: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: {
          confidenceScore: true,
        },
      },
    },
  });
  const allDocuments = await prisma.financeDocument.findMany({
    where: { workspaceId: access.workspaceId },
    select: {
      id: true,
      documentType: true,
      status: true,
    },
  });

  const pendingCount = allDocuments.filter((row) =>
    pendingStatuses.includes(row.status),
  ).length;
  const syncedCount = allDocuments.filter(
    (row) => row.status === "SYNCED",
  ).length;
  const failedCount = allDocuments.filter(
    (row) => row.status === "SYNC_FAILED",
  ).length;
  const salesCount = allDocuments.filter(
    (row) => salesDocumentTypes.includes(row.documentType),
  ).length;
  const purchaseCount = allDocuments.filter(
    (row) => purchaseDocumentTypes.includes(row.documentType),
  ).length;

  const kpis = [
    {
      label: "Total documents",
      value: allDocuments.length,
      accent: "var(--accent-blue)",
    },
    {
      label: "Pending confirmation / sync",
      value: pendingCount,
      accent: "var(--warn)",
    },
    { label: "Sales documents", value: salesCount, accent: "var(--ink-3)" },
    { label: "Purchase documents", value: purchaseCount, accent: "var(--info)" },
    { label: "Synced", value: syncedCount, accent: "var(--ok)" },
    { label: "Sync failed", value: failedCount, accent: "var(--danger)" },
  ];

  const typeOptions = [
    { value: "all", label: "All types" },
    { value: "sales", label: "Sales" },
    { value: "purchase", label: "Purchase" },
  ] as const;
  const statusOptions = [
    { value: "all", label: "All statuses" },
    { value: "pending", label: "Pending confirmation / sync" },
    { value: "synced", label: "Synced" },
    { value: "failed", label: "Sync failed" },
  ] as const;

  function buildFilterHref(nextType: string, nextStatus: string) {
    const params = new URLSearchParams({
      type: nextType,
      status: nextStatus,
    });
    if (q) params.set("q", q);
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    return `/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance/documents?${params.toString()}`;
  }

  const pillBase =
    "inline-flex items-center rounded-md border px-3 py-1 text-[13px] font-medium transition";
  const pillActive = "border-primary bg-primary text-primary-foreground";
  const pillIdle =
    "border-input bg-card text-foreground hover:bg-muted";

  return (
    <div className="space-y-5">
      {/* KPI row */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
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

      {/* Upload */}
      <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-foreground">
          Upload document
        </h2>
        <p className="mt-1 text-[12.5px] text-muted-foreground">
          Upload a sales or purchase document. The system extracts the fields,
          assigns the counterparty, then routes it through auto-sync, accountant
          confirmation, or customer confirmation based on your risk policy.
        </p>
        <div className="mt-3">
          <DocumentUploadForm workspaceSlug={workspaceSlug} />
        </div>
      </section>

      {/* Filter bar */}
      <section className="rounded-lg border border-border bg-card p-4 shadow-sm">
        <form className="mb-4 grid gap-3 lg:grid-cols-[minmax(0,1fr)_160px_160px_auto]">
          <input type="hidden" name="type" value={type} />
          <input type="hidden" name="status" value={status} />
          <label className="space-y-1.5">
            <span className="block text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">
              Search
            </span>
            <input
              name="q"
              defaultValue={q}
              placeholder="Search doc no, file name, or party"
              className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20"
            />
          </label>
          <label className="space-y-1.5">
            <span className="block text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">
              From
            </span>
            <input
              type="date"
              name="from"
              defaultValue={from}
              className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20"
            />
          </label>
          <label className="space-y-1.5">
            <span className="block text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">
              To
            </span>
            <input
              type="date"
              name="to"
              defaultValue={to}
              className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20"
            />
          </label>
          <div className="flex items-end gap-2">
            <button
              type="submit"
              className="inline-flex h-10 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition hover:bg-primary/90"
            >
              Apply filters
            </button>
            <Link
              href={`/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance/documents`}
              className="inline-flex h-10 items-center rounded-md border border-input bg-card px-4 text-sm font-medium text-foreground transition hover:bg-muted"
            >
              Reset
            </Link>
          </div>
        </form>
        <div className="space-y-3 border-t border-border pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">
              Type
            </span>
            {typeOptions.map((option) => (
              <Link
                key={option.value}
                href={buildFilterHref(option.value, status)}
                className={`${pillBase} ${
                  type === option.value ? pillActive : pillIdle
                }`}
              >
                {option.label}
              </Link>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">
              Status
            </span>
            {statusOptions.map((option) => (
              <Link
                key={option.value}
                href={buildFilterHref(type, option.value)}
                className={`${pillBase} ${
                  status === option.value ? pillActive : pillIdle
                }`}
              >
                {option.label}
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Documents table */}
      <section className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
        <div className="flex items-center justify-between border-b border-border px-5 py-3">
          <h2 className="text-sm font-semibold text-foreground">Documents</h2>
        </div>
        <PaginatedTable
          colSpan={10}
          initialPageSize={20}
          emptyState="No sales or purchase documents match this filter yet. Upload a document above to get started."
          head={
            <tr className="bg-muted text-left text-[12px] uppercase tracking-[0.04em] text-muted-foreground">
              <th className="px-4 py-3 font-semibold">Doc no</th>
              <th className="px-4 py-3 font-semibold">File name</th>
              <th className="px-4 py-3 font-semibold">Type</th>
              <th className="px-4 py-3 font-semibold">Party</th>
              <th className="px-4 py-3 font-semibold">SQL object</th>
              <th className="px-4 py-3 text-right font-semibold">Total</th>
              <th className="px-4 py-3 text-right font-semibold">Confidence</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 font-semibold">Updated</th>
              <th className="px-4 py-3" />
            </tr>
          }
          rows={documents.map((document) => {
            const meta = statusMeta(document.status);
            return (
              <tr
                key={document.id}
                className="border-t border-border hover:bg-muted/50"
              >
                <td className="px-4 py-3 font-medium tabular-nums text-foreground">
                  {document.header?.docNo || "—"}
                </td>
                <td className="max-w-[220px] truncate px-4 py-3 text-muted-foreground">
                  {document.sourceFileName}
                </td>
                <td className="px-4 py-3 text-foreground">
                  {DOCUMENT_TYPE_LABEL[document.documentType] ||
                    humanize(document.documentType)}
                </td>
                <td className="px-4 py-3 text-foreground">
                  {document.header?.partyContact
                    ? `${document.header.partyContact.code} — ${document.header.partyContact.name}`
                    : "—"}
                </td>
                <td className="px-4 py-3 text-foreground">
                  {sqlObjectLabel(document.header?.resolvedSqlObjectType)}
                </td>
                <td className="px-4 py-3 text-right tabular-nums text-foreground">
                  {formatTotal(
                    document.header?.totalAmount,
                    document.header?.currencyCode,
                  )}
                </td>
                <td className="px-4 py-3 text-right tabular-nums text-foreground">
                  {confidenceLabel(document.extractions[0]?.confidenceScore)}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${BADGE_TONE_CLASS[meta.tone]}`}
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-current" />
                    {meta.label}
                  </span>
                </td>
                <td className="px-4 py-3 tabular-nums text-muted-foreground">
                  {formatDateTime(document.updatedAt)}
                </td>
                <td className="px-4 py-3 text-right">
                  <Link
                    href={`/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance/documents/${encodeURIComponent(document.id)}`}
                    className="text-[13px] font-medium text-primary hover:underline"
                  >
                    Open
                  </Link>
                </td>
              </tr>
            );
          })}
        />
      </section>
    </div>
  );
}
