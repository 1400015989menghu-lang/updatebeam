import Link from "next/link";
import type { Metadata } from "next";

import { SignOutButton } from "@/components/auth/sign-out-button";
import { ReviewQueueCard } from "@/components/review/review-queue-card";
import { requireInternalReviewAccess } from "@/lib/internal-review-access";
import { getReviewQueuePageData, type ReviewQueueItemRecord } from "@/lib/review-queue";

export const metadata: Metadata = {
  title: "Review queue",
};

const STAT_META: Record<string, { label: string; accent: string }> = {
  open: { label: "Open", accent: "var(--warn)" },
  reviewing: { label: "Reviewing", accent: "var(--info)" },
  resolved: { label: "Resolved", accent: "var(--ok)" },
  dismissed: { label: "Dismissed", accent: "var(--accent-blue)" },
};

export default async function InternalReviewQueuePage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; sourceSlug?: string; targetDate?: string }>;
}) {
  const access = await requireInternalReviewAccess("/internal/review-queue");

  const params = await searchParams;
  const data = await getReviewQueuePageData({
    status: params.status,
    sourceSlug: params.sourceSlug,
    targetDate: params.targetDate,
  });

  const fieldClass =
    "h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20";
  const labelClass =
    "block text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground";

  return (
    <main className="min-h-screen bg-background px-6 py-8">
      <div className="mx-auto max-w-7xl space-y-5">
        {/* Header */}
        <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                Review queue
              </h1>
              <p className="mt-1 max-w-3xl text-[13px] leading-6 text-muted-foreground">
                Open an item, verify the source manually, then publish a
                non-public internal update or close the task with a decision
                trail.
              </p>
            </div>
            <div className="flex flex-col items-end gap-2 text-right">
              <div>
                <div className="text-[12px] text-muted-foreground">Signed in</div>
                <div className="text-sm font-semibold text-foreground">
                  {access.email || access.name || "Internal operator"}
                </div>
                <div className="text-[12px] text-muted-foreground">
                  Workspace · {access.workspaceName}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link
                  href={`/app/workspaces/${encodeURIComponent(access.workspaceSlug)}`}
                  className="inline-flex h-9 items-center rounded-md border border-input bg-card px-3 text-[13px] font-medium text-foreground transition hover:bg-muted"
                >
                  Workspace home
                </Link>
                <SignOutButton />
              </div>
            </div>
          </div>

          {/* Stat row */}
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {Object.entries(data.stats).map(([key, value]) => {
              const meta = STAT_META[key] || { label: key, accent: "var(--accent-blue)" };
              return (
                <div
                  key={key}
                  className="flex flex-col rounded-lg border border-border bg-card p-4 shadow-sm"
                  style={{ borderLeft: `3px solid ${meta.accent}` }}
                >
                  <div className="text-[12.5px] font-medium text-muted-foreground">
                    {meta.label}
                  </div>
                  <div className="mt-auto pt-2.5 text-[22px] font-semibold tabular-nums text-foreground">
                    {value}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Filters */}
        <section className="rounded-lg border border-border bg-card p-4 shadow-sm">
          <form className="grid gap-3 md:grid-cols-[1fr_1fr_1fr_auto] md:items-end">
            <label className="space-y-1.5">
              <span className={labelClass}>Status</span>
              <select name="status" defaultValue={data.filters.status || ""} className={fieldClass}>
                <option value="">All statuses</option>
                <option value="open">Open</option>
                <option value="reviewing">Reviewing</option>
                <option value="resolved">Resolved</option>
                <option value="dismissed">Dismissed</option>
              </select>
            </label>
            <label className="space-y-1.5">
              <span className={labelClass}>Source</span>
              <select name="sourceSlug" defaultValue={data.filters.sourceSlug || ""} className={fieldClass}>
                <option value="">All sources</option>
                {data.sourceOptions.map((source) => (
                  <option key={source.slug} value={source.slug}>
                    {source.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1.5">
              <span className={labelClass}>Target date</span>
              <input
                type="date"
                name="targetDate"
                defaultValue={data.filters.targetDate || ""}
                className={fieldClass}
              />
            </label>
            <div className="flex items-end gap-2">
              <button
                type="submit"
                className="inline-flex h-10 items-center rounded-md bg-primary px-4 text-[13px] font-medium text-primary-foreground transition hover:bg-primary/90"
              >
                Apply filters
              </button>
              <Link
                href="/internal/review-queue"
                className="inline-flex h-10 items-center rounded-md border border-input bg-card px-4 text-[13px] font-medium text-foreground transition hover:bg-muted"
              >
                Reset
              </Link>
            </div>
          </form>
        </section>

        {/* Items */}
        <section className="space-y-5">
          {data.items.length ? (
            data.items.map((item: ReviewQueueItemRecord) => (
              <ReviewQueueCard key={item.id} item={item} />
            ))
          ) : (
            <div className="rounded-lg border border-dashed border-border bg-card px-6 py-16 text-center text-sm text-muted-foreground">
              No review items matched the current filters.
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
