import type { Prisma } from "@prisma/client";
import Link from "next/link";

import { ReviewQueueActions } from "@/components/finance/review-queue-actions";
import { PaginatedTable } from "@/components/ui/pagination";
import { getWorkspaceAutomationPolicy } from "@/lib/finance/automation-policy";
import { buildFinanceCustomerConfirmationUrl } from "@/lib/finance/customer-confirmation";
import { classifyCustomerDeliveryError } from "@/lib/finance/error-categorization";
import { prisma } from "@/lib/prisma";
import { requireWorkspaceAccess } from "@/lib/workspaces";

const tabs = [
  {
    key: "open",
    label: "All pending",
    statuses: [
      "REQUIRES_BUSINESS_CONFIRMATION",
      "PENDING_INTERNAL_REVIEW",
      "PENDING_CUSTOMER_CONFIRMATION",
      "APPROVED",
    ],
  },
  {
    key: "business",
    label: "Pending business assignment",
    statuses: ["REQUIRES_BUSINESS_CONFIRMATION"],
  },
  {
    key: "internal",
    label: "Pending accountant confirmation",
    statuses: ["PENDING_INTERNAL_REVIEW"],
  },
  {
    key: "customer",
    label: "Awaiting customer reply",
    statuses: ["PENDING_CUSTOMER_CONFIRMATION"],
  },
  {
    key: "approved",
    label: "Ready to sync",
    statuses: ["APPROVED"],
  },
  {
    key: "rejected",
    label: "Rejected",
    statuses: ["REJECTED"],
  },
] as const;

const salesDocumentTypes = [
  "SALES_RECEIVABLE",
  "SALES_RECEIPT",
  "SALES_ADJUSTMENT",
] as const;

const purchaseDocumentTypes = [
  "PURCHASE_INVOICE",
  "PURCHASE_PAYMENT",
] as const;

type BadgeTone = "soft" | "info" | "warn" | "ok" | "danger" | "accent";

const BADGE_TONE_CLASS: Record<BadgeTone, string> = {
  soft: "bg-secondary text-muted-foreground",
  info: "bg-info-soft text-info",
  warn: "bg-warn-soft text-warn",
  ok: "bg-ok-soft text-ok",
  danger: "bg-danger-soft text-danger",
  accent: "bg-accent text-accent-foreground",
};

const DOCUMENT_STATUS_META: Record<string, { label: string; tone: BadgeTone }> =
  {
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
    APPROVED: { label: "Ready to sync", tone: "accent" },
    REJECTED: { label: "Rejected", tone: "danger" },
  };

function humanize(value: string) {
  if (!value) {
    return "—";
  }
  const lower = value.toLowerCase().replace(/_/g, " ");
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

function statusMeta(status: string) {
  return (
    DOCUMENT_STATUS_META[status] || {
      label: humanize(status),
      tone: "soft" as BadgeTone,
    }
  );
}

function StatusPill({ status }: { status: string }) {
  const meta = statusMeta(status);
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${BADGE_TONE_CLASS[meta.tone]}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {meta.label}
    </span>
  );
}

function isHighRisk(value: string | null | undefined) {
  return Boolean(value && value.toUpperCase().includes("HIGH"));
}

function sqlObjectLabel(value: string | null | undefined) {
  switch (value) {
    case "CUSTOMERINVOICE":
      return "Customer invoice";
    case "SUPPLIERINVOICE":
      return "Supplier invoice";
    case "PURCHASEINVOICE":
      return "Purchase invoice";
    case "PAYMENT":
      return "Payment";
    default:
      return value ? humanize(value) : "—";
  }
}

function documentTypeLabel(value: string | null | undefined) {
  switch (value) {
    case "PURCHASE_INVOICE":
      return "Purchase invoice";
    case "SALES_RECEIVABLE":
      return "Sales invoice";
    default:
      return value ? humanize(value) : "—";
  }
}

function confidenceLabel(value: number | null | undefined) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "—";
  }
  const pct = value <= 1 ? value * 100 : value;
  return `${Math.round(pct)}%`;
}

function deliveryStatusLabel(value: string | null | undefined) {
  switch (value) {
    case "SENT":
    case "DELIVERED":
      return { label: "Delivered", tone: "ok" as BadgeTone };
    case "FAILED":
      return { label: "Failed", tone: "danger" as BadgeTone };
    case "PENDING":
      return { label: "Sending", tone: "info" as BadgeTone };
    default:
      return { label: "Not sent", tone: "soft" as BadgeTone };
  }
}

function formatDate(value: Date) {
  return value.toISOString().slice(0, 16).replace("T", " ");
}

function buildReviewsHref(input: {
  workspaceSlug: string;
  tab: string;
  q?: string;
  documentType?: string;
  risk?: string;
  amount?: string;
  delivery?: string;
  returnTo?: string | null;
  returnLabel?: string | null;
}) {
  const params = new URLSearchParams();
  params.set("tab", input.tab);

  if (input.q) {
    params.set("q", input.q);
  }

  if (input.documentType && input.documentType !== "all") {
    params.set("documentType", input.documentType);
  }

  if (input.risk && input.risk !== "all") {
    params.set("risk", input.risk);
  }

  if (input.amount && input.amount !== "all") {
    params.set("amount", input.amount);
  }

  if (input.delivery && input.delivery !== "all") {
    params.set("delivery", input.delivery);
  }

  if (input.returnTo) {
    params.set("returnTo", input.returnTo);
  }

  if (input.returnLabel) {
    params.set("returnLabel", input.returnLabel);
  }

  return `/app/workspaces/${encodeURIComponent(input.workspaceSlug)}/finance/reviews?${params.toString()}`;
}

export default async function FinanceReviewsPage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceSlug: string }>;
  searchParams?: Promise<{
    tab?: string;
    q?: string;
    documentType?: string;
    risk?: string;
    amount?: string;
    delivery?: string;
    returnTo?: string;
    returnLabel?: string;
  }>;
}) {
  const { workspaceSlug } = await params;
  const resolvedSearchParams = (await searchParams) || {};
  const activeTab =
    tabs.find((tab) => tab.key === resolvedSearchParams.tab)?.key || "open";
  const activeStatuses =
    tabs.find((tab) => tab.key === activeTab)?.statuses || [
      "REQUIRES_BUSINESS_CONFIRMATION",
      "PENDING_INTERNAL_REVIEW",
      "PENDING_CUSTOMER_CONFIRMATION",
      "APPROVED",
    ];
  const q = (resolvedSearchParams.q || "").trim();
  const activeDocumentTypeFilter =
    resolvedSearchParams.documentType === "sales" ||
    resolvedSearchParams.documentType === "purchase"
      ? resolvedSearchParams.documentType
      : "all";
  const activeRiskFilter = resolvedSearchParams.risk === "high" ? "high" : "all";
  const activeAmountFilter =
    resolvedSearchParams.amount === "high" ? "high" : "all";
  const activeDeliveryFilter =
    resolvedSearchParams.delivery === "failed"
      ? "failed"
      : resolvedSearchParams.delivery === "not_sent"
        ? "not_sent"
        : "all";
  const returnTo =
    typeof resolvedSearchParams.returnTo === "string"
      ? resolvedSearchParams.returnTo
      : null;
  const returnLabel =
    typeof resolvedSearchParams.returnLabel === "string"
      ? resolvedSearchParams.returnLabel
      : "Back to failed sync jobs";

  const access = await requireWorkspaceAccess({
    workspaceSlug,
    callbackUrl: `/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance/reviews`,
  });
  const policy = await getWorkspaceAutomationPolicy(access.workspaceId);
  const financeHomeHref = `/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance?focusStep=04#finance-process-overview`;

  const where: Prisma.FinanceDocumentWhereInput = {
    workspaceId: access.workspaceId,
    status: {
      in: [...activeStatuses],
    },
  };
  const andFilters: Prisma.FinanceDocumentWhereInput[] = [];
  const headerWhere: Prisma.FinanceDocumentHeaderWhereInput = {};

  if (activeDocumentTypeFilter === "sales") {
    where.documentType = { in: [...salesDocumentTypes] };
  } else if (activeDocumentTypeFilter === "purchase") {
    where.documentType = { in: [...purchaseDocumentTypes] };
  }

  if (activeRiskFilter === "high") {
    headerWhere.riskLevel = "HIGH_RISK";
  }

  if (activeAmountFilter === "high") {
    headerWhere.totalAmount = {
      gte: policy.highAmountThreshold,
    };
  }

  if (Object.keys(headerWhere).length > 0) {
    andFilters.push({ header: { is: headerWhere } });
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

  if (andFilters.length) {
    where.AND = andFilters;
  }

  if (activeDeliveryFilter === "failed") {
    where.approvals = {
      some: {
        approvalType: "CUSTOMER",
        lastDeliveryStatus: "FAILED",
      },
    };
  }

  if (activeDeliveryFilter === "not_sent") {
    where.approvals = {
      some: {
        approvalType: "CUSTOMER",
        status: "PENDING",
        sentCount: 0,
      },
    };
  }

  const [documents, counts, contactOptions] = await Promise.all([
    prisma.financeDocument.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      take: 50,
      include: {
        header: {
          include: {
            partyContact: {
              select: {
                id: true,
                code: true,
                name: true,
              },
            },
          },
        },
        approvals: {
          where: {
            approvalType: "CUSTOMER",
          },
          orderBy: { createdAt: "desc" },
          take: 1,
          select: {
            sentCount: true,
            lastSentAt: true,
            lastDeliveryStatus: true,
            lastDeliveryError: true,
            customerEmail: true,
            customerToken: true,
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
    }),
    Promise.all(
      tabs.map((tab) =>
        prisma.financeDocument.count({
          where: {
            workspaceId: access.workspaceId,
            status: {
              in: [...tab.statuses],
            },
          },
        }),
      ),
    ),
    prisma.financeContact.findMany({
      where: {
        workspaceId: access.workspaceId,
        active: true,
        contactType: {
          in: ["CUSTOMER", "SUPPLIER"],
        },
      },
      orderBy: [{ contactType: "asc" }, { name: "asc" }],
      select: {
        id: true,
        code: true,
        name: true,
        contactType: true,
      },
      take: 500,
    }),
  ]);

  const filterPillClass = (active: boolean) =>
    `inline-flex items-center rounded-md border px-3 py-1.5 text-[13px] font-medium transition ${
      active
        ? "border-primary bg-primary text-primary-foreground"
        : "border-input bg-card text-foreground hover:bg-muted"
    }`;

  const riskFilters = [
    {
      key: "risk-all",
      label: "All risk",
      active: activeRiskFilter === "all",
      href: buildReviewsHref({
        workspaceSlug,
        tab: activeTab,
        q,
        documentType: activeDocumentTypeFilter,
        risk: "all",
        amount: activeAmountFilter,
        delivery: activeDeliveryFilter,
        returnTo,
        returnLabel,
      }),
    },
    {
      key: "risk-high",
      label: "High risk",
      active: activeRiskFilter === "high",
      href: buildReviewsHref({
        workspaceSlug,
        tab: activeTab,
        q,
        documentType: activeDocumentTypeFilter,
        risk: "high",
        amount: activeAmountFilter,
        delivery: activeDeliveryFilter,
        returnTo,
        returnLabel,
      }),
    },
    {
      key: "amount-all",
      label: "All amounts",
      active: activeAmountFilter === "all",
      href: buildReviewsHref({
        workspaceSlug,
        tab: activeTab,
        q,
        documentType: activeDocumentTypeFilter,
        risk: activeRiskFilter,
        amount: "all",
        delivery: activeDeliveryFilter,
        returnTo,
        returnLabel,
      }),
    },
    {
      key: "amount-high",
      label: `High amount ≥ RM ${policy.highAmountThreshold.toLocaleString(
        "en-MY",
        { minimumFractionDigits: 2, maximumFractionDigits: 2 },
      )}`,
      active: activeAmountFilter === "high",
      href: buildReviewsHref({
        workspaceSlug,
        tab: activeTab,
        q,
        documentType: activeDocumentTypeFilter,
        risk: activeRiskFilter,
        amount: "high",
        delivery: activeDeliveryFilter,
        returnTo,
        returnLabel,
      }),
    },
  ];

  const deliveryFilters = [
    {
      key: "delivery-all",
      label: "All delivery",
      active: activeDeliveryFilter === "all",
      href: buildReviewsHref({
        workspaceSlug,
        tab: activeTab,
        q,
        documentType: activeDocumentTypeFilter,
        risk: activeRiskFilter,
        amount: activeAmountFilter,
        delivery: "all",
        returnTo,
        returnLabel,
      }),
    },
    {
      key: "delivery-failed",
      label: "Email failed",
      active: activeDeliveryFilter === "failed",
      href: buildReviewsHref({
        workspaceSlug,
        tab: activeTab,
        q,
        documentType: activeDocumentTypeFilter,
        risk: activeRiskFilter,
        amount: activeAmountFilter,
        delivery: "failed",
        returnTo,
        returnLabel,
      }),
    },
    {
      key: "delivery-not-sent",
      label: "Not sent",
      active: activeDeliveryFilter === "not_sent",
      href: buildReviewsHref({
        workspaceSlug,
        tab: activeTab,
        q,
        documentType: activeDocumentTypeFilter,
        risk: activeRiskFilter,
        amount: activeAmountFilter,
        delivery: "not_sent",
        returnTo,
        returnLabel,
      }),
    },
  ];

  return (
    <div className="space-y-5">
      {/* Action row */}
      <div className="flex flex-wrap items-center justify-end gap-2">
        {returnTo ? (
          <Link
            href={returnTo}
            className="inline-flex h-9 items-center rounded-md border border-input bg-card px-3 text-[13px] font-medium text-foreground transition hover:bg-muted"
          >
            {returnLabel}
          </Link>
        ) : null}
        <Link
          href={financeHomeHref}
          className="inline-flex h-9 items-center rounded-md border border-input bg-card px-3 text-[13px] font-medium text-foreground transition hover:bg-muted"
        >
          Back to launchpad
        </Link>
      </div>

      {/* Stage tabs */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((tab, index) => (
          <Link
            key={tab.key}
            href={buildReviewsHref({
              workspaceSlug,
              tab: tab.key,
              q,
              documentType: activeDocumentTypeFilter,
              risk: activeRiskFilter,
              amount: activeAmountFilter,
              delivery: activeDeliveryFilter,
              returnTo,
              returnLabel,
            })}
            className={`inline-flex items-center gap-2 rounded-md border px-3.5 py-2 text-[13px] font-medium transition ${
              activeTab === tab.key
                ? "border-primary bg-primary text-primary-foreground"
                : "border-input bg-card text-foreground hover:bg-muted"
            }`}
          >
            {tab.label}
            <span
              className={`inline-flex min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums ${
                activeTab === tab.key
                  ? "bg-primary-foreground/20 text-primary-foreground"
                  : "bg-muted text-muted-foreground"
              }`}
            >
              {counts[index]}
            </span>
          </Link>
        ))}
      </div>

      {/* Filter bar */}
      <section className="rounded-lg border border-border bg-card p-4 shadow-sm">
        <form className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_180px_auto]">
          <input type="hidden" name="tab" value={activeTab} />
          <input type="hidden" name="risk" value={activeRiskFilter} />
          <input type="hidden" name="amount" value={activeAmountFilter} />
          <input type="hidden" name="delivery" value={activeDeliveryFilter} />
          {returnTo ? <input type="hidden" name="returnTo" value={returnTo} /> : null}
          {returnLabel ? (
            <input type="hidden" name="returnLabel" value={returnLabel} />
          ) : null}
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
              Document type
            </span>
            <select
              name="documentType"
              defaultValue={activeDocumentTypeFilter}
              className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20"
            >
              <option value="all">All types</option>
              <option value="sales">Sales</option>
              <option value="purchase">Purchase</option>
            </select>
          </label>
          <div className="flex items-end gap-2">
            <button
              type="submit"
              className="inline-flex h-10 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition hover:bg-primary/90"
            >
              Apply filters
            </button>
            <Link
              href={buildReviewsHref({
                workspaceSlug,
                tab: activeTab,
                returnTo,
                returnLabel,
              })}
              className="inline-flex h-10 items-center rounded-md border border-input bg-card px-4 text-sm font-medium text-foreground transition hover:bg-muted"
            >
              Reset
            </Link>
          </div>
        </form>
        <div className="text-[12px] font-semibold uppercase tracking-[0.04em] text-muted-foreground">
          Filters
        </div>
        <div className="mt-3 flex flex-wrap gap-2 border-t border-border pt-3">
          {riskFilters.map((filter) => (
            <Link
              key={filter.key}
              href={filter.href}
              className={filterPillClass(filter.active)}
            >
              {filter.label}
            </Link>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          {deliveryFilters.map((filter) => (
            <Link
              key={filter.key}
              href={filter.href}
              className={filterPillClass(filter.active)}
            >
              {filter.label}
            </Link>
          ))}
        </div>
      </section>

      {/* Confirmation queue table */}
      <section className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
        <PaginatedTable
          colSpan={9}
          initialPageSize={20}
          emptyState="No documents match the current filters."
          head={
            <tr className="bg-muted text-left text-[12px] uppercase tracking-[0.04em] text-muted-foreground">
              <th className="px-4 py-2.5 font-semibold">Document</th>
              <th className="px-4 py-2.5 font-semibold">Status</th>
              <th className="px-4 py-2.5 font-semibold">Party</th>
              <th className="px-4 py-2.5 font-semibold">Target object</th>
              <th className="px-4 py-2.5 font-semibold">Risk</th>
              <th className="px-4 py-2.5 text-right font-semibold">
                Confidence
              </th>
              <th className="px-4 py-2.5 font-semibold">Customer email</th>
              <th className="px-4 py-2.5 font-semibold">Updated</th>
              <th className="px-4 py-2.5 font-semibold">Actions</th>
            </tr>
          }
          rows={documents.map((document) => {
            const approval = document.approvals[0] || null;
            const delivery = deliveryStatusLabel(approval?.lastDeliveryStatus);
            const deliveryError =
              approval?.lastDeliveryStatus === "FAILED"
                ? classifyCustomerDeliveryError({
                    message: approval.lastDeliveryError || null,
                  })
                : null;
            const highRisk = isHighRisk(document.header?.riskLevel);

            return (
              <tr
                key={document.id}
                className="border-t border-border align-top hover:bg-muted/50"
              >
                <td className="px-4 py-3">
                  <Link
                    href={`/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance/documents/${encodeURIComponent(document.id)}`}
                    className="font-medium text-foreground hover:text-primary"
                  >
                    {document.header?.docNo || document.sourceFileName}
                  </Link>
                  <div className="mt-0.5 text-[12px] text-muted-foreground">
                    {documentTypeLabel(document.documentType)}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <StatusPill status={document.status} />
                </td>
                <td className="px-4 py-3 text-foreground">
                  {document.header?.partyContact ? (
                    <>
                      <div className="font-medium">
                        {document.header.partyContact.name}
                      </div>
                      <div className="mt-0.5 text-[12px] text-muted-foreground">
                        {document.header.partyContact.code}
                      </div>
                    </>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </td>
                <td className="px-4 py-3 text-foreground">
                  {sqlObjectLabel(document.header?.resolvedSqlObjectType)}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${
                      highRisk
                        ? BADGE_TONE_CLASS.danger
                        : BADGE_TONE_CLASS.soft
                    }`}
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-current" />
                    {highRisk ? "High risk" : "Normal"}
                  </span>
                </td>
                <td className="px-4 py-3 text-right tabular-nums text-foreground">
                  {confidenceLabel(document.extractions[0]?.confidenceScore)}
                </td>
                <td className="px-4 py-3">
                  {approval ? (
                    <div className="space-y-1">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${BADGE_TONE_CLASS[delivery.tone]}`}
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-current" />
                        {delivery.label}
                      </span>
                      <div className="text-[12px] text-muted-foreground tabular-nums">
                        {approval.sentCount
                          ? `Sent ${approval.sentCount}×`
                          : "Not sent yet"}
                        {approval.lastSentAt
                          ? ` · ${formatDate(approval.lastSentAt)}`
                          : ""}
                      </div>
                      {deliveryError ? (
                        <div className="text-[12px] font-medium text-danger">
                          Delivery issue detected
                        </div>
                      ) : null}
                    </div>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </td>
                <td className="px-4 py-3 text-[12.5px] tabular-nums text-muted-foreground">
                  {formatDate(document.updatedAt)}
                </td>
                <td className="px-4 py-3">
                  <ReviewQueueActions
                    workspaceSlug={workspaceSlug}
                    documentId={document.id}
                    documentType={document.documentType}
                    documentStatus={document.status}
                    syncDecision={document.header?.syncDecision || null}
                    currentTargetSqlObject={
                      document.header?.resolvedSqlObjectType || null
                    }
                    returnTo={returnTo}
                    returnLabel={returnLabel}
                    currentPartyContactId={
                      document.header?.partyContact?.id || null
                    }
                    contactOptions={contactOptions}
                    customerConfirmationTask={
                      approval
                        ? {
                            sentCount: approval.sentCount,
                            customerEmail: approval.customerEmail,
                            lastDeliveryError: approval.lastDeliveryError,
                            errorLabel: deliveryError?.label || null,
                            confirmationUrl: approval.customerToken
                              ? buildFinanceCustomerConfirmationUrl(
                                  approval.customerToken,
                                )
                              : null,
                          }
                        : null
                    }
                  />
                </td>
              </tr>
            );
          })}
        />
      </section>
    </div>
  );
}
