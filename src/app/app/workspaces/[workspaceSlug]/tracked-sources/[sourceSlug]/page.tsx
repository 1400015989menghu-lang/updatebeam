import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";

import { TrackedSourceDetailForm } from "@/components/workspace/tracked-source-detail-form";
import {
  TRACKED_SOURCE_ADAPTER_LABELS,
  TRACKED_SOURCE_AUTOMATION_LABELS,
  TRACKED_SOURCE_SOURCE_TYPE_LABELS,
} from "@/lib/monitoring";
import { getWorkspaceTrackedSourceBySlug } from "@/lib/monitoring-service";
import { requireWorkspaceAccess } from "@/lib/workspaces";

export const metadata: Metadata = {
  title: "Tracked source",
};

function statusBadge(isActive: boolean, isPublic: boolean) {
  if (!isPublic) {
    return isActive ? "bg-info-soft text-info" : "bg-secondary text-muted-foreground";
  }
  return isActive ? "bg-ok-soft text-ok" : "bg-warn-soft text-warn";
}

function statusLabel(isActive: boolean, isPublic: boolean) {
  if (!isPublic) {
    return isActive ? "Internal only" : "Draft";
  }
  return isActive ? "Public live" : "Paused public";
}

function acceptanceBadge(acceptanceTier: string) {
  switch (acceptanceTier) {
    case "stable":
      return "bg-ok-soft text-ok";
    case "observe":
      return "bg-warn-soft text-warn";
    default:
      return "bg-danger-soft text-danger";
  }
}

const RUN_STATUS_META: Record<string, { label: string; badge: string }> = {
  success: { label: "Succeeded", badge: "bg-ok-soft text-ok" },
  review_required: { label: "Review required", badge: "bg-warn-soft text-warn" },
  failed: { label: "Failed", badge: "bg-danger-soft text-danger" },
  timeout: { label: "Timed out", badge: "bg-danger-soft text-danger" },
  empty: { label: "No items", badge: "bg-secondary text-muted-foreground" },
  skipped: { label: "Skipped", badge: "bg-secondary text-muted-foreground" },
};

function runMeta(status: string) {
  return (
    RUN_STATUS_META[status] || {
      label: status.replace(/_/g, " "),
      badge: "bg-secondary text-muted-foreground",
    }
  );
}

export default async function WorkspaceTrackedSourceDetailPage({
  params,
}: {
  params: Promise<{ workspaceSlug: string; sourceSlug: string }>;
}) {
  const { workspaceSlug, sourceSlug } = await params;
  await requireWorkspaceAccess({
    workspaceSlug,
    callbackUrl: `/app/workspaces/${encodeURIComponent(workspaceSlug)}/tracked-sources/${encodeURIComponent(sourceSlug)}`,
  });

  const source = await getWorkspaceTrackedSourceBySlug(sourceSlug);
  if (!source) {
    notFound();
  }

  const base = `/app/workspaces/${encodeURIComponent(workspaceSlug)}/tracked-sources/${encodeURIComponent(source.slug)}`;

  const kpis = [
    { label: "Active subscriptions", value: source.counts.activeSubscriptions },
    { label: "Linked requests", value: source.counts.linkedRequests },
    { label: "Published updates", value: source.counts.updates },
    { label: "Review items", value: source.counts.reviewItems },
    { label: "Runs recorded", value: source.counts.runs },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[12px] font-medium text-muted-foreground">Tracked source</p>
            <h1 className="mt-1 truncate text-2xl font-semibold tracking-tight text-foreground">
              {source.name}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${statusBadge(source.isActive, source.isPublic)}`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-current" />
                {statusLabel(source.isActive, source.isPublic)}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${acceptanceBadge(source.acceptanceTier)}`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-current" />
                {source.acceptanceLabel}
              </span>
              <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[12px] font-medium text-muted-foreground">
                {TRACKED_SOURCE_ADAPTER_LABELS[source.adapterType] || source.adapterType}
              </span>
              <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[12px] font-medium text-muted-foreground">
                {TRACKED_SOURCE_SOURCE_TYPE_LABELS[source.sourceType] || source.sourceType}
              </span>
            </div>
            <p className="mt-3 max-w-3xl text-[13px] leading-6 text-muted-foreground">
              {source.description ||
                "No description yet. This draft still needs operator curation before it becomes a polished public source."}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link
              href={`/app/workspaces/${encodeURIComponent(workspaceSlug)}/tracked-sources`}
              className="inline-flex h-9 items-center rounded-md border border-input bg-card px-3 text-[13px] font-medium text-foreground transition hover:bg-muted"
            >
              Back to registry
            </Link>
            <Link
              href={`${base}/activity`}
              className="inline-flex h-9 items-center rounded-md border border-input bg-card px-3 text-[13px] font-medium text-foreground transition hover:bg-muted"
            >
              Open full activity
            </Link>
            {source.isPublic ? (
              <Link
                href={`/sources/${encodeURIComponent(source.slug)}`}
                className="inline-flex h-9 items-center rounded-md bg-primary px-3 text-[13px] font-medium text-primary-foreground transition hover:bg-primary/90"
              >
                Open public page
              </Link>
            ) : null}
          </div>
        </div>

        <dl className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
          {kpis.map((kpi) => (
            <div key={kpi.label} className="rounded-md border border-border bg-muted/40 px-3 py-2.5">
              <dt className="text-[12px] text-muted-foreground">{kpi.label}</dt>
              <dd className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">
                {kpi.value}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
        {/* LEFT */}
        <div className="space-y-5">
          {/* Recent runs */}
          <section className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
            <div className="flex items-center justify-between border-b border-border px-5 py-3">
              <h2 className="text-sm font-semibold text-foreground">Recent runs</h2>
              <Link
                href={`${base}/activity#runs`}
                className="text-[13px] font-medium text-primary hover:underline"
              >
                View all
              </Link>
            </div>
            {source.recentRuns.length ? (
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="bg-muted text-left text-[12px] uppercase tracking-[0.04em] text-muted-foreground">
                    <th className="px-5 py-2.5 font-semibold">Status</th>
                    <th className="px-3 py-2.5 font-semibold">Target date</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Inserted</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Updated</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Reviews</th>
                    <th className="px-5 py-2.5 font-semibold">Finished</th>
                  </tr>
                </thead>
                <tbody>
                  {source.recentRuns.map((run) => {
                    const meta = runMeta(run.status);
                    return (
                      <tr key={run.id} className="border-t border-border hover:bg-muted/50">
                        <td className="px-5 py-3">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${meta.badge}`}
                          >
                            <span className="h-1.5 w-1.5 rounded-full bg-current" />
                            {meta.label}
                          </span>
                        </td>
                        <td className="px-3 py-3 tabular-nums text-foreground">{run.targetDate}</td>
                        <td className="px-3 py-3 text-right tabular-nums text-foreground">
                          {run.insertedCount}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums text-foreground">
                          {run.updatedCount}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums text-foreground">
                          {run.reviewItemCount}
                        </td>
                        <td className="px-5 py-3 tabular-nums text-muted-foreground">
                          {run.finishedAt.slice(0, 10)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <div className="px-5 py-10 text-center text-sm text-muted-foreground">
                No source runs have been recorded yet.
              </div>
            )}
          </section>

          {/* Recent updates */}
          <section className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
            <div className="flex items-center justify-between border-b border-border px-5 py-3">
              <h2 className="text-sm font-semibold text-foreground">Recent updates</h2>
              <Link
                href={`${base}/activity#updates`}
                className="text-[13px] font-medium text-primary hover:underline"
              >
                View all
              </Link>
            </div>
            {source.recentUpdates.length ? (
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="bg-muted text-left text-[12px] uppercase tracking-[0.04em] text-muted-foreground">
                    <th className="px-5 py-2.5 font-semibold">Title</th>
                    <th className="px-3 py-2.5 font-semibold">Visibility</th>
                    <th className="px-3 py-2.5 font-semibold">Date</th>
                    <th className="px-5 py-2.5" />
                  </tr>
                </thead>
                <tbody>
                  {source.recentUpdates.map((update) => (
                    <tr key={update.id} className="border-t border-border hover:bg-muted/50">
                      <td className="px-5 py-3">
                        <Link
                          href={`${base}/updates/${encodeURIComponent(update.slug)}`}
                          className="font-medium text-foreground hover:text-primary"
                        >
                          {update.title}
                        </Link>
                        <div className="mt-0.5 text-[12px] text-muted-foreground">{update.label}</div>
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${update.isPublic ? "bg-ok-soft text-ok" : "bg-secondary text-muted-foreground"}`}
                        >
                          <span className="h-1.5 w-1.5 rounded-full bg-current" />
                          {update.isPublic ? "Public" : "Private"}
                        </span>
                      </td>
                      <td className="px-3 py-3 tabular-nums text-muted-foreground">{update.date}</td>
                      <td className="px-5 py-3 text-right">
                        <Link
                          href={`${base}/updates/${encodeURIComponent(update.slug)}`}
                          className="text-[13px] font-medium text-primary hover:underline"
                        >
                          Open
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="px-5 py-10 text-center text-sm text-muted-foreground">
                No source updates have been published yet.
              </div>
            )}
          </section>

          {/* Recent review items */}
          <section className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
            <div className="flex items-center justify-between border-b border-border px-5 py-3">
              <h2 className="text-sm font-semibold text-foreground">Recent review items</h2>
              <Link
                href={`${base}/activity#review-items`}
                className="text-[13px] font-medium text-primary hover:underline"
              >
                View all
              </Link>
            </div>
            {source.recentReviewItems.length ? (
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="bg-muted text-left text-[12px] uppercase tracking-[0.04em] text-muted-foreground">
                    <th className="px-5 py-2.5 font-semibold">Summary</th>
                    <th className="px-3 py-2.5 font-semibold">Status</th>
                    <th className="px-3 py-2.5 font-semibold">Priority</th>
                    <th className="px-3 py-2.5 font-semibold">Target</th>
                    <th className="px-5 py-2.5" />
                  </tr>
                </thead>
                <tbody>
                  {source.recentReviewItems.map((item) => (
                    <tr key={item.id} className="border-t border-border hover:bg-muted/50">
                      <td className="px-5 py-3">
                        <Link
                          href={`${base}/review-items/${encodeURIComponent(item.id)}`}
                          className="font-medium text-foreground hover:text-primary"
                        >
                          {item.summary}
                        </Link>
                        <div className="mt-0.5 text-[12px] text-muted-foreground">
                          {item.queueReason}
                        </div>
                      </td>
                      <td className="px-3 py-3 capitalize text-muted-foreground">{item.status}</td>
                      <td className="px-3 py-3 capitalize text-muted-foreground">{item.priority}</td>
                      <td className="px-3 py-3 tabular-nums text-muted-foreground">
                        {item.targetDate}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <Link
                          href={`${base}/review-items/${encodeURIComponent(item.id)}`}
                          className="text-[13px] font-medium text-primary hover:underline"
                        >
                          Open
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="px-5 py-10 text-center text-sm text-muted-foreground">
                No review items have been queued yet.
              </div>
            )}
          </section>
        </div>

        {/* RIGHT */}
        <div className="space-y-5">
          <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-foreground">Reliability</h2>
            <p className="mt-2 text-[13px] leading-6 text-muted-foreground">
              {source.acceptanceDescription}
            </p>
            <dl className="mt-4 space-y-2.5 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Acceptance</dt>
                <dd>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${acceptanceBadge(source.acceptanceTier)}`}
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-current" />
                    {source.acceptanceLabel}
                  </span>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Review mode</dt>
                <dd className="font-medium text-foreground">{source.reviewModeLabel}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Automation</dt>
                <dd className="font-medium text-foreground">
                  {TRACKED_SOURCE_AUTOMATION_LABELS[source.automationMode] || source.automationMode}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Last successful run</dt>
                <dd className="font-medium tabular-nums text-foreground">
                  {source.lastSuccessfulRunAt ? source.lastSuccessfulRunAt.slice(0, 10) : "Not yet"}
                </dd>
              </div>
            </dl>
          </section>
        </div>
      </div>

      <TrackedSourceDetailForm source={source} />
    </div>
  );
}
