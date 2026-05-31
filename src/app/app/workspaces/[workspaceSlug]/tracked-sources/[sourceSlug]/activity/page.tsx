import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";

import { RunTrackedSourceCard } from "@/components/workspace/run-tracked-source-card";
import { getWorkspaceTrackedSourceActivityWithFilters } from "@/lib/monitoring-service";
import { requireWorkspaceAccess } from "@/lib/workspaces";

export const metadata: Metadata = {
  title: "Tracked source activity",
};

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

const fieldClass =
  "h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20";
const labelClass =
  "block text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground";

export default async function WorkspaceTrackedSourceActivityPage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceSlug: string; sourceSlug: string }>;
  searchParams: Promise<{
    targetDate?: string;
    runStatus?: string;
    updateVisibility?: string;
    reviewStatus?: string;
  }>;
}) {
  const [{ workspaceSlug, sourceSlug }, filters] = await Promise.all([params, searchParams]);
  await requireWorkspaceAccess({
    workspaceSlug,
    callbackUrl: `/app/workspaces/${encodeURIComponent(workspaceSlug)}/tracked-sources/${encodeURIComponent(sourceSlug)}/activity`,
  });

  const data = await getWorkspaceTrackedSourceActivityWithFilters(sourceSlug, filters);
  if (!data) {
    notFound();
  }

  const base = `/app/workspaces/${encodeURIComponent(workspaceSlug)}/tracked-sources/${encodeURIComponent(data.source.slug)}`;

  return (
    <div className="space-y-5">
      {/* Header */}
      <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[12px] font-medium text-muted-foreground">Source activity</p>
            <h1 className="mt-1 truncate text-2xl font-semibold tracking-tight text-foreground">
              {data.source.name}
            </h1>
            <p className="mt-2 max-w-3xl text-[13px] leading-6 text-muted-foreground">
              Full history of runs, published updates, and manual review items for this tracked
              source.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href={base}
              className="inline-flex h-9 items-center rounded-md border border-input bg-card px-3 text-[13px] font-medium text-foreground transition hover:bg-muted"
            >
              Back to source
            </Link>
            <Link
              href={`/internal/review-queue?sourceSlug=${encodeURIComponent(data.source.slug)}`}
              className="inline-flex h-9 items-center rounded-md bg-primary px-3 text-[13px] font-medium text-primary-foreground transition hover:bg-primary/90"
            >
              Filtered review queue
            </Link>
          </div>
        </div>
      </section>

      <RunTrackedSourceCard
        slug={data.source.slug}
        workspaceSlug={workspaceSlug}
        latestRecordedRun={data.latestRecordedRun}
        lastSuccessfulRunAt={data.lastSuccessfulRunAt}
      />

      {/* Filters + stats */}
      <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-foreground">Activity filters</h2>
            <p className="mt-1 max-w-2xl text-[12.5px] leading-6 text-muted-foreground">
              Filter runs, updates, and review items together by date or by status.
            </p>
          </div>
          <dl className="grid grid-cols-3 gap-3">
            <div className="rounded-md border border-border bg-muted/40 px-3 py-2.5">
              <dt className="text-[12px] text-muted-foreground">Runs</dt>
              <dd className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">
                {data.stats.runCount}
              </dd>
              <dd className="text-[11.5px] text-muted-foreground">
                {data.stats.successfulRunCount} succeeded
              </dd>
            </div>
            <div className="rounded-md border border-border bg-muted/40 px-3 py-2.5">
              <dt className="text-[12px] text-muted-foreground">Updates</dt>
              <dd className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">
                {data.stats.updateCount}
              </dd>
              <dd className="text-[11.5px] text-muted-foreground">
                {data.stats.publicUpdateCount} public
              </dd>
            </div>
            <div className="rounded-md border border-border bg-muted/40 px-3 py-2.5">
              <dt className="text-[12px] text-muted-foreground">Review items</dt>
              <dd className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">
                {data.stats.reviewItemCount}
              </dd>
              <dd className="text-[11.5px] text-muted-foreground">
                {data.stats.openReviewItemCount} open
              </dd>
            </div>
          </dl>
        </div>

        <form className="mt-5 grid gap-3 md:grid-cols-4">
          <label className="space-y-1.5">
            <span className={labelClass}>Target date</span>
            <input
              type="date"
              name="targetDate"
              defaultValue={data.filters.targetDate}
              className={fieldClass}
            />
          </label>
          <label className="space-y-1.5">
            <span className={labelClass}>Run status</span>
            <select name="runStatus" defaultValue={data.filters.runStatus} className={fieldClass}>
              <option value="">All runs</option>
              <option value="success">Succeeded</option>
              <option value="review_required">Review required</option>
              <option value="failed">Failed</option>
              <option value="empty">No items</option>
              <option value="skipped">Skipped</option>
              <option value="timeout">Timed out</option>
            </select>
          </label>
          <label className="space-y-1.5">
            <span className={labelClass}>Update visibility</span>
            <select
              name="updateVisibility"
              defaultValue={data.filters.updateVisibility}
              className={fieldClass}
            >
              <option value="">All updates</option>
              <option value="public">Public only</option>
              <option value="private">Private only</option>
            </select>
          </label>
          <label className="space-y-1.5">
            <span className={labelClass}>Review status</span>
            <select
              name="reviewStatus"
              defaultValue={data.filters.reviewStatus}
              className={fieldClass}
            >
              <option value="">All review items</option>
              <option value="open">Open</option>
              <option value="reviewing">Reviewing</option>
              <option value="resolved">Resolved</option>
              <option value="dismissed">Dismissed</option>
            </select>
          </label>
          <div className="flex items-end gap-2 md:col-span-4">
            <button
              type="submit"
              className="inline-flex h-10 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition hover:bg-primary/90"
            >
              Apply filters
            </button>
            <Link
              href={`${base}/activity`}
              className="inline-flex h-10 items-center rounded-md border border-input bg-card px-4 text-sm font-medium text-foreground transition hover:bg-muted"
            >
              Reset
            </Link>
          </div>
        </form>
      </section>

      {/* Runs */}
      <section id="runs" className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
        <div className="border-b border-border px-5 py-3">
          <h2 className="text-sm font-semibold text-foreground">Runs</h2>
          {data.filters.targetDate || data.filters.runStatus ? (
            <p className="mt-0.5 text-[12.5px] text-muted-foreground">
              Filtered{data.filters.targetDate ? ` for ${data.filters.targetDate}` : ""}
              {data.filters.runStatus ? ` with status ${runMeta(data.filters.runStatus).label}` : ""}.
            </p>
          ) : null}
        </div>
        {data.runs.length ? (
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-muted text-left text-[12px] uppercase tracking-[0.04em] text-muted-foreground">
                <th className="px-5 py-2.5 font-semibold">Status</th>
                <th className="px-3 py-2.5 font-semibold">Target date</th>
                <th className="px-3 py-2.5 text-right font-semibold">Candidates</th>
                <th className="px-3 py-2.5 text-right font-semibold">Inserted</th>
                <th className="px-3 py-2.5 text-right font-semibold">Updated</th>
                <th className="px-3 py-2.5 text-right font-semibold">Reviews</th>
                <th className="px-3 py-2.5 font-semibold">Finished</th>
                <th className="px-5 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {data.runs.map((run) => {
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
                      {run.candidateCount}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums text-foreground">
                      {run.insertedCount}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums text-foreground">
                      {run.updatedCount}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums text-foreground">
                      {run.reviewItemCount}
                    </td>
                    <td className="px-3 py-3 tabular-nums text-muted-foreground">
                      {run.finishedAt.slice(0, 10)}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <Link
                        href={`${base}/runs/${encodeURIComponent(run.id)}`}
                        className="text-[13px] font-medium text-primary hover:underline"
                      >
                        Open
                      </Link>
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

      {/* Updates */}
      <section
        id="updates"
        className="overflow-hidden rounded-lg border border-border bg-card shadow-sm"
      >
        <div className="border-b border-border px-5 py-3">
          <h2 className="text-sm font-semibold text-foreground">Updates</h2>
          {data.filters.targetDate || data.filters.updateVisibility ? (
            <p className="mt-0.5 text-[12.5px] text-muted-foreground">
              Filtered{data.filters.targetDate ? ` for ${data.filters.targetDate}` : ""}
              {data.filters.updateVisibility ? ` to ${data.filters.updateVisibility} updates` : ""}.
            </p>
          ) : null}
        </div>
        {data.updates.length ? (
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
              {data.updates.map((update) => (
                <tr key={update.id} className="border-t border-border hover:bg-muted/50">
                  <td className="px-5 py-3">
                    <Link
                      href={`${base}/updates/${encodeURIComponent(update.slug)}`}
                      className="font-medium text-foreground hover:text-primary"
                    >
                      {update.title}
                    </Link>
                    <div className="mt-0.5 text-[12px] text-muted-foreground">{update.label}</div>
                    {update.summary ? (
                      <div className="mt-1 line-clamp-2 text-[12.5px] leading-5 text-muted-foreground">
                        {update.summary}
                      </div>
                    ) : null}
                  </td>
                  <td className="px-3 py-3 align-top">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${update.isPublic ? "bg-ok-soft text-ok" : "bg-secondary text-muted-foreground"}`}
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-current" />
                      {update.isPublic ? "Public" : "Private"}
                    </span>
                  </td>
                  <td className="px-3 py-3 align-top tabular-nums text-muted-foreground">
                    {update.date}
                  </td>
                  <td className="px-5 py-3 text-right align-top whitespace-nowrap">
                    <Link
                      href={`${base}/updates/${encodeURIComponent(update.slug)}`}
                      className="text-[13px] font-medium text-primary hover:underline"
                    >
                      Open
                    </Link>
                    {update.isPublic ? (
                      <>
                        <span className="px-1.5 text-muted-foreground">·</span>
                        <Link
                          href={`/updates/${encodeURIComponent(data.source.slug)}/${encodeURIComponent(update.slug)}`}
                          className="text-[13px] font-medium text-primary hover:underline"
                        >
                          Public
                        </Link>
                      </>
                    ) : null}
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

      {/* Review items */}
      <section
        id="review-items"
        className="overflow-hidden rounded-lg border border-border bg-card shadow-sm"
      >
        <div className="border-b border-border px-5 py-3">
          <h2 className="text-sm font-semibold text-foreground">Review items</h2>
          {data.filters.targetDate || data.filters.reviewStatus ? (
            <p className="mt-0.5 text-[12.5px] text-muted-foreground">
              Filtered{data.filters.targetDate ? ` for ${data.filters.targetDate}` : ""}
              {data.filters.reviewStatus ? ` with status ${data.filters.reviewStatus}` : ""}.
            </p>
          ) : null}
        </div>
        {data.reviewItems.length ? (
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-muted text-left text-[12px] uppercase tracking-[0.04em] text-muted-foreground">
                <th className="px-5 py-2.5 font-semibold">Summary</th>
                <th className="px-3 py-2.5 font-semibold">Status</th>
                <th className="px-3 py-2.5 font-semibold">Priority</th>
                <th className="px-3 py-2.5 font-semibold">Target</th>
                <th className="px-3 py-2.5 font-semibold">Logged</th>
                <th className="px-5 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {data.reviewItems.map((item) => (
                <tr key={item.id} className="border-t border-border hover:bg-muted/50">
                  <td className="px-5 py-3">
                    <Link
                      href={`${base}/review-items/${encodeURIComponent(item.id)}`}
                      className="font-medium text-foreground hover:text-primary"
                    >
                      {item.summary}
                    </Link>
                    <div className="mt-0.5 text-[12px] text-muted-foreground">{item.queueReason}</div>
                  </td>
                  <td className="px-3 py-3 capitalize text-muted-foreground">{item.status}</td>
                  <td className="px-3 py-3 capitalize text-muted-foreground">{item.priority}</td>
                  <td className="px-3 py-3 tabular-nums text-muted-foreground">{item.targetDate}</td>
                  <td className="px-3 py-3 tabular-nums text-muted-foreground">
                    {item.resolvedAt
                      ? `Resolved ${item.resolvedAt.slice(0, 10)}`
                      : item.createdAt.slice(0, 10)}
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
  );
}
