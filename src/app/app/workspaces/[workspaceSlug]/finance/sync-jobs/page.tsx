import Link from "next/link";

import { SyncRetryButton } from "@/components/finance/sync-retry-button";
import { classifyFinanceError } from "@/lib/finance/error-categorization";
import { prisma } from "@/lib/prisma";
import { requireWorkspaceAccess } from "@/lib/workspaces";

type BadgeTone = "soft" | "info" | "ok" | "danger";

const BADGE_TONE_CLASS: Record<BadgeTone, string> = {
  soft: "bg-secondary text-muted-foreground",
  info: "bg-info-soft text-info",
  ok: "bg-ok-soft text-ok",
  danger: "bg-danger-soft text-danger",
};

const SYNC_JOB_STATUS_META: Record<string, { label: string; tone: BadgeTone }> =
  {
    QUEUED: { label: "Queued", tone: "soft" },
    RUNNING: { label: "Running", tone: "info" },
    SUCCEEDED: { label: "Succeeded", tone: "ok" },
    FAILED: { label: "Failed", tone: "danger" },
    CANCELED: { label: "Canceled", tone: "soft" },
  };

function humanize(value: string) {
  if (!value) {
    return "—";
  }
  const lower = value.toLowerCase().replace(/_/g, " ");
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

function jobStatusMeta(status: string) {
  return (
    SYNC_JOB_STATUS_META[status] || {
      label: humanize(status),
      tone: "soft" as BadgeTone,
    }
  );
}

function StatusPill({ status }: { status: string }) {
  const meta = jobStatusMeta(status);
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${BADGE_TONE_CLASS[meta.tone]}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {meta.label}
    </span>
  );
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

function documentStatusLabel(value: string | null | undefined) {
  switch (value) {
    case "SYNCED":
      return "Synced";
    case "SYNC_FAILED":
      return "Sync failed";
    case "SYNCING":
      return "Syncing";
    case "APPROVED":
      return "Ready to sync";
    default:
      return value ? humanize(value) : "—";
  }
}

function triggerLabel(value: string) {
  switch (value) {
    case "MANUAL":
      return "Manual";
    case "AUTO":
    case "AUTOMATIC":
      return "Automatic";
    case "SCHEDULED":
      return "Scheduled";
    default:
      return humanize(value);
  }
}

function formatDateTime(value: Date | null | undefined) {
  return value ? value.toISOString().slice(0, 16).replace("T", " ") : "—";
}

function buildWorkspaceSettingsHref(
  workspaceSlug: string,
  anchor?: string,
  returnTo?: string | null,
  returnLabel?: string | null,
) {
  const query = new URLSearchParams();
  if (returnTo) {
    query.set("returnTo", returnTo);
  }
  if (returnLabel) {
    query.set("returnLabel", returnLabel);
  }

  const base = `/app/workspaces/${encodeURIComponent(workspaceSlug)}/settings`;
  const suffix = query.toString();
  return `${base}${suffix ? `?${suffix}` : ""}${anchor ? `#${anchor}` : ""}`;
}

function buildReviewQueueReturnHref(input: {
  workspaceSlug: string;
  tab: string;
  returnTo?: string | null;
  returnLabel?: string | null;
}) {
  const params = new URLSearchParams();
  params.set("tab", input.tab);
  if (input.returnTo) {
    params.set("returnTo", input.returnTo);
  }
  if (input.returnLabel) {
    params.set("returnLabel", input.returnLabel);
  }

  return `/app/workspaces/${encodeURIComponent(input.workspaceSlug)}/finance/reviews?${params.toString()}`;
}

function buildDocumentSectionHref(input: {
  workspaceSlug: string;
  documentId: string;
  sectionId: string;
  issue?: string;
  returnTo?: string | null;
  returnLabel?: string | null;
}) {
  const query = new URLSearchParams();
  if (input.issue) {
    query.set("issue", input.issue);
  }
  if (input.returnTo) {
    query.set("returnTo", input.returnTo);
  }
  if (input.returnLabel) {
    query.set("returnLabel", input.returnLabel);
  }

  const base = `/app/workspaces/${encodeURIComponent(input.workspaceSlug)}/finance/documents/${encodeURIComponent(input.documentId)}`;
  const suffix = query.toString();
  return `${base}${suffix ? `?${suffix}` : ""}#${input.sectionId}`;
}

function resolveSyncRepairAction(input: {
  workspaceSlug: string;
  documentId?: string | null;
  documentStatus?: string | null;
  errorLabel?: string | null;
  returnTo?: string | null;
  returnLabel?: string | null;
}) {
  switch (input.errorLabel) {
    case "未选择客商":
      return input.documentId
        ? {
            label: "Confirm business assignment",
            description:
              "Confirm the customer or supplier for this document, then re-sync to SQL.",
            href: buildDocumentSectionHref({
              workspaceSlug: input.workspaceSlug,
              documentId: input.documentId,
              sectionId: "finance-document-header",
              issue: "missing_counterparty",
              returnTo: input.returnTo,
              returnLabel: input.returnLabel,
            }),
          }
        : null;
    case "票据行缺少科目":
      return input.documentId
        ? {
            label: "Add account code",
            description:
              "A line on this document is missing an account code. Fill it in, then re-sync.",
            href: buildDocumentSectionHref({
              workspaceSlug: input.workspaceSlug,
              documentId: input.documentId,
              sectionId: "finance-line-items",
              issue: "missing_account_code",
              returnTo: input.returnTo,
              returnLabel: input.returnLabel,
            }),
          }
        : null;
    case "未确认目标 SQL 对象":
      return input.documentId
        ? {
            label: "Confirm target object",
            description:
              "Confirm the target accounting object for this document, then re-sync.",
            href: buildDocumentSectionHref({
              workspaceSlug: input.workspaceSlug,
              documentId: input.documentId,
              sectionId: "finance-sync-decision",
              issue: "sql_object_not_confirmed",
              returnTo: input.returnTo,
              returnLabel: input.returnLabel,
            }),
          }
        : null;
    case "票据结构化数据缺失":
      return input.documentId
        ? {
            label: "Review document",
            description:
              "Check that the document header and captured fields are complete, then re-sync.",
            href: buildDocumentSectionHref({
              workspaceSlug: input.workspaceSlug,
              documentId: input.documentId,
              sectionId: "finance-document-header",
              issue: "missing_document_data",
              returnTo: input.returnTo,
              returnLabel: input.returnLabel,
            }),
          }
        : null;
    case "未配置 SQL 连接":
      return {
        label: "Check SQL settings",
        description:
          "This workspace has no usable SQL connection yet. Complete the settings, then retry the sync.",
        href: buildWorkspaceSettingsHref(
          input.workspaceSlug,
          "finance-sql-settings",
          input.returnTo,
          input.returnLabel,
        ),
      };
    case "确认流程未完成":
      return {
        label: "Open confirmation queue",
        description:
          "This document still needs confirmation. Finish the confirmation flow, then re-sync.",
        href: buildReviewQueueReturnHref({
          workspaceSlug: input.workspaceSlug,
          tab:
            input.documentStatus === "PENDING_CUSTOMER_CONFIRMATION"
              ? "customer"
              : input.documentStatus === "PENDING_INTERNAL_REVIEW"
                ? "internal"
                : "open",
          returnTo: input.returnTo,
          returnLabel: input.returnLabel,
        }),
      };
    default:
      return null;
  }
}

export default async function FinanceSyncJobsPage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceSlug: string }>;
  searchParams?: Promise<{ documentId?: string; status?: string }>;
}) {
  const { workspaceSlug } = await params;
  const resolvedSearchParams = (await searchParams) || {};
  const access = await requireWorkspaceAccess({
    workspaceSlug,
    callbackUrl: `/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance/sync-jobs`,
  });
  const highlightedDocumentId =
    typeof resolvedSearchParams.documentId === "string" &&
    resolvedSearchParams.documentId.trim()
      ? resolvedSearchParams.documentId
      : null;
  const activeStatusFilter =
    resolvedSearchParams.status === "failed" ? "failed" : "all";
  const currentSyncContextParams = new URLSearchParams();
  if (highlightedDocumentId) {
    currentSyncContextParams.set("documentId", highlightedDocumentId);
  }
  if (activeStatusFilter === "failed") {
    currentSyncContextParams.set("status", "failed");
  }
  const currentSyncContextHref = `/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance/sync-jobs${currentSyncContextParams.toString() ? `?${currentSyncContextParams.toString()}` : ""}`;
  const financeHomeHref = `/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance?focusStep=05#finance-process-overview`;
  const allJobsHref = `/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance/sync-jobs`;
  const failedJobsHref = `${allJobsHref}?status=failed`;
  const workspace = await prisma.workspace.findUnique({
    where: { slug: workspaceSlug },
    select: {
      financeSqlSyncJobs: {
        where:
          highlightedDocumentId || activeStatusFilter === "failed"
            ? {
                ...(highlightedDocumentId
                  ? { entityId: highlightedDocumentId }
                  : {}),
                ...(activeStatusFilter === "failed"
                  ? { status: "FAILED" }
                  : {}),
              }
            : undefined,
        select: {
          id: true,
          status: true,
          entityType: true,
          entityId: true,
          sqlObjectType: true,
          attemptCount: true,
          lastErrorMessage: true,
          createdAt: true,
          finishedAt: true,
          logs: {
            orderBy: { createdAt: "desc" },
            take: 1,
            select: {
              resultStatus: true,
              errorCategory: true,
              createdAt: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 20,
      },
      financeMasterSyncRuns: {
        select: {
          id: true,
          status: true,
          triggerType: true,
          customerCount: true,
          supplierCount: true,
          stockItemCount: true,
          taxCount: true,
          termsCount: true,
        },
        orderBy: { createdAt: "desc" },
        take: 10,
      },
    },
  });
  const allJobs = workspace?.financeSqlSyncJobs || [];
  const documentIds = allJobs.map((job) => job.entityId);
  const documents = documentIds.length
    ? await prisma.financeDocument.findMany({
        where: {
          workspaceId: access.workspaceId,
          id: {
            in: documentIds,
          },
        },
        select: {
          id: true,
          sourceFileName: true,
          documentType: true,
          status: true,
          header: {
            select: {
              docNo: true,
              resolvedSqlObjectType: true,
              partyContact: {
                select: {
                  code: true,
                  name: true,
                },
              },
            },
          },
        },
      })
    : [];
  const documentMap = new Map(
    documents.map((document) => [document.id, document]),
  );
  const syncMetrics: Array<{ label: string; value: number; tone: BadgeTone }> = [
    {
      label: "Queued",
      value: allJobs.filter((job) => job.status === "QUEUED").length,
      tone: "soft",
    },
    {
      label: "Running",
      value: allJobs.filter((job) => job.status === "RUNNING").length,
      tone: "info",
    },
    {
      label: "Succeeded",
      value: allJobs.filter((job) => job.status === "SUCCEEDED").length,
      tone: "ok",
    },
    {
      label: "Failed",
      value: allJobs.filter((job) => job.status === "FAILED").length,
      tone: "danger",
    },
    {
      label: "Canceled",
      value: allJobs.filter((job) => job.status === "CANCELED").length,
      tone: "soft",
    },
  ];

  const metricAccent: Record<BadgeTone, string> = {
    soft: "var(--accent-blue)",
    info: "var(--accent-blue)",
    ok: "var(--ok)",
    danger: "var(--danger)",
  };

  return (
    <div className="space-y-5">
      {/* Action row */}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Link
          href={activeStatusFilter === "failed" ? allJobsHref : failedJobsHref}
          className="inline-flex h-9 items-center rounded-md border border-input bg-card px-3 text-[13px] font-medium text-foreground transition hover:bg-muted"
        >
          {activeStatusFilter === "failed"
            ? "Show all jobs"
            : "Show failed only"}
        </Link>
        <Link
          href={financeHomeHref}
          className="inline-flex h-9 items-center rounded-md border border-input bg-card px-3 text-[13px] font-medium text-foreground transition hover:bg-muted"
        >
          Back to launchpad
        </Link>
      </div>

      {/* KPI row */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {syncMetrics.map((metric) => (
          <div
            key={metric.label}
            className="flex flex-col rounded-lg border border-border bg-card p-4 shadow-sm"
            style={{ borderLeft: `3px solid ${metricAccent[metric.tone]}` }}
          >
            <div className="text-[12.5px] font-medium leading-snug text-muted-foreground">
              {metric.label}
            </div>
            <div className="mt-auto pt-2.5 text-[22px] font-semibold tabular-nums text-foreground">
              {metric.value}
            </div>
          </div>
        ))}
      </div>

      {/* Context banner */}
      {highlightedDocumentId || activeStatusFilter === "failed" ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-info/40 bg-info-soft px-4 py-3 text-sm text-info">
          <div className="space-y-1">
            {highlightedDocumentId ? (
              <div>Showing sync jobs for a single document.</div>
            ) : null}
            {activeStatusFilter === "failed" ? (
              <div>
                Showing failed jobs only, so the last-step issues stay at the
                top.
              </div>
            ) : null}
          </div>
          <Link
            href={allJobsHref}
            className="inline-flex h-8 items-center rounded-md border border-info/40 bg-card px-3 text-[13px] font-medium text-info transition hover:bg-info-soft"
          >
            Show all jobs
          </Link>
        </div>
      ) : null}

      <div className="grid gap-5 xl:grid-cols-[1fr_320px]">
        {/* LEFT: SQL write jobs */}
        <section className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
          <div className="border-b border-border px-5 py-3">
            <h2 className="text-sm font-semibold text-foreground">
              SQL write jobs
            </h2>
            <p className="mt-0.5 text-[12.5px] text-muted-foreground">
              Failed jobs retry automatically; you can also retry manually.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-muted text-left text-[12px] uppercase tracking-[0.04em] text-muted-foreground">
                  <th className="px-4 py-2.5 font-semibold">Document</th>
                  <th className="px-4 py-2.5 font-semibold">Target object</th>
                  <th className="px-4 py-2.5 font-semibold">Status</th>
                  <th className="px-4 py-2.5 text-right font-semibold">
                    Attempts
                  </th>
                  <th className="px-4 py-2.5 font-semibold">Finished</th>
                  <th className="px-4 py-2.5 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {allJobs.length ? (
                  allJobs.map((job) => {
                    const document = documentMap.get(job.entityId) || null;
                    const latestLog = job.logs[0] || null;
                    const hasError = Boolean(
                      job.lastErrorMessage || latestLog?.errorCategory,
                    );
                    const classifiedError = classifyFinanceError({
                      category: latestLog?.errorCategory || null,
                      message:
                        job.lastErrorMessage ||
                        latestLog?.errorCategory ||
                        null,
                    });
                    const repairAction = resolveSyncRepairAction({
                      workspaceSlug,
                      documentId: document?.id || null,
                      documentStatus: document?.status || null,
                      errorLabel: hasError ? classifiedError.label : null,
                      returnTo: currentSyncContextHref,
                      returnLabel: "Back to failed sync jobs",
                    });
                    const highlighted =
                      highlightedDocumentId &&
                      job.entityId === highlightedDocumentId;

                    return (
                      <tr
                        key={job.id}
                        className={`border-t border-border align-top ${
                          highlighted ? "bg-accent-soft" : "hover:bg-muted/50"
                        }`}
                      >
                        <td className="px-4 py-3">
                          <div className="font-medium text-foreground">
                            {document?.header?.docNo ||
                              document?.sourceFileName ||
                              sqlObjectLabel(job.sqlObjectType)}
                          </div>
                          <div className="mt-0.5 text-[12px] text-muted-foreground">
                            {document?.header?.partyContact
                              ? `${document.header.partyContact.name}`
                              : sqlObjectLabel(job.entityType)}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-foreground">
                          {sqlObjectLabel(
                            document?.header?.resolvedSqlObjectType ||
                              job.sqlObjectType,
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <StatusPill status={job.status} />
                          {hasError ? (
                            <div className="mt-1.5 text-[12px] font-medium text-danger">
                              Needs attention
                            </div>
                          ) : null}
                          {repairAction ? (
                            <div className="mt-2 rounded-md border border-warn/40 bg-warn-soft px-2.5 py-2 text-[12px] text-warn">
                              <div className="font-semibold">Suggested fix</div>
                              <div className="mt-1">
                                {repairAction.description}
                              </div>
                              <div className="mt-2">
                                <Link
                                  href={repairAction.href}
                                  className="inline-flex h-7 items-center rounded-md border border-warn/50 bg-card px-2.5 font-medium text-warn"
                                >
                                  {repairAction.label}
                                </Link>
                              </div>
                            </div>
                          ) : null}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-foreground">
                          {job.attemptCount}
                        </td>
                        <td className="px-4 py-3 text-[12.5px] tabular-nums text-muted-foreground">
                          {formatDateTime(job.finishedAt)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-col gap-2">
                            {document ? (
                              <Link
                                href={`/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance/documents/${encodeURIComponent(document.id)}`}
                                className="inline-flex h-7 items-center rounded-md border border-input bg-card px-2.5 text-[12px] font-medium text-foreground transition hover:bg-muted"
                              >
                                Open document
                              </Link>
                            ) : null}
                            {document && job.status === "FAILED" ? (
                              <SyncRetryButton
                                workspaceSlug={workspaceSlug}
                                documentId={document.id}
                              />
                            ) : null}
                          </div>
                          {document ? (
                            <div className="mt-1 text-[12px] text-muted-foreground">
                              {documentStatusLabel(document.status)}
                            </div>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-16 text-center text-sm text-muted-foreground"
                    >
                      No sync jobs yet. Once a document posts to SQL, its result
                      and any retry options appear here.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* RIGHT: master-data sync runs */}
        <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-foreground">
            Master-data sync runs
          </h2>
          <p className="mt-0.5 text-[12.5px] text-muted-foreground">
            Recent pushes of customers, suppliers, items, tax codes and terms.
          </p>
          <div className="mt-3 space-y-2.5">
            {workspace?.financeMasterSyncRuns.length ? (
              workspace.financeMasterSyncRuns.map((run) => (
                <div
                  key={run.id}
                  className="rounded-md border border-border bg-muted/40 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold text-foreground">
                      {triggerLabel(run.triggerType)}
                    </span>
                    <StatusPill status={run.status} />
                  </div>
                  <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[12.5px]">
                    <div className="flex justify-between">
                      <dt className="text-muted-foreground">Customers</dt>
                      <dd className="font-medium tabular-nums text-foreground">
                        {run.customerCount}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-muted-foreground">Suppliers</dt>
                      <dd className="font-medium tabular-nums text-foreground">
                        {run.supplierCount}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-muted-foreground">Stock items</dt>
                      <dd className="font-medium tabular-nums text-foreground">
                        {run.stockItemCount}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-muted-foreground">Tax codes</dt>
                      <dd className="font-medium tabular-nums text-foreground">
                        {run.taxCount}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-muted-foreground">Payment terms</dt>
                      <dd className="font-medium tabular-nums text-foreground">
                        {run.termsCount}
                      </dd>
                    </div>
                  </dl>
                </div>
              ))
            ) : (
              <div className="rounded-md border border-dashed border-border bg-muted/40 px-4 py-10 text-center text-sm text-muted-foreground">
                No master-data sync runs yet.
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
