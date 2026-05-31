import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";

import { ReviewItemActionCard } from "@/components/workspace/review-item-action-card";
import { getWorkspaceTrackedSourceReviewItemDetail } from "@/lib/monitoring-service";
import { requireWorkspaceAccess } from "@/lib/workspaces";

export const metadata: Metadata = {
  title: "Review item detail",
};

const REVIEW_STATUS_META: Record<string, { label: string; badge: string }> = {
  open: { label: "Open", badge: "bg-info-soft text-info" },
  reviewing: { label: "Reviewing", badge: "bg-warn-soft text-warn" },
  resolved: { label: "Resolved", badge: "bg-ok-soft text-ok" },
  dismissed: { label: "Dismissed", badge: "bg-secondary text-muted-foreground" },
};

function statusMeta(status: string) {
  return (
    REVIEW_STATUS_META[status] || {
      label: status.replace(/_/g, " "),
      badge: "bg-secondary text-muted-foreground",
    }
  );
}

function formatDateTime(value: string | null | undefined) {
  return value ? value.slice(0, 19).replace("T", " ") : null;
}

export default async function WorkspaceTrackedSourceReviewItemDetailPage({
  params,
}: {
  params: Promise<{ workspaceSlug: string; sourceSlug: string; reviewItemId: string }>;
}) {
  const { workspaceSlug, sourceSlug, reviewItemId } = await params;
  await requireWorkspaceAccess({
    workspaceSlug,
    callbackUrl: `/app/workspaces/${encodeURIComponent(workspaceSlug)}/tracked-sources/${encodeURIComponent(sourceSlug)}/review-items/${encodeURIComponent(reviewItemId)}`,
  });

  const data = await getWorkspaceTrackedSourceReviewItemDetail(sourceSlug, reviewItemId);
  if (!data) {
    notFound();
  }

  const base = `/app/workspaces/${encodeURIComponent(workspaceSlug)}/tracked-sources/${encodeURIComponent(data.source.slug)}`;
  const meta = statusMeta(data.reviewItem.status);
  const reviewState = data.reviewItem.details.reviewState;
  const publishedUpdate = reviewState.publishedUpdate;

  return (
    <div className="space-y-5">
      {/* Header */}
      <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[12px] font-medium text-muted-foreground">Review item</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground">
              {data.reviewItem.summary}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${meta.badge}`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-current" />
                {meta.label}
              </span>
              <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[12px] font-medium capitalize text-muted-foreground">
                {data.reviewItem.priority}
              </span>
              <span className="text-sm tabular-nums text-muted-foreground">
                Target {data.reviewItem.targetDate}
              </span>
            </div>
            <p className="mt-3 max-w-3xl text-[13px] leading-6 text-muted-foreground">
              {data.reviewItem.queueReason} for {data.source.name}.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href={`${base}/activity#review-items`}
              className="inline-flex h-9 items-center rounded-md border border-input bg-card px-3 text-[13px] font-medium text-foreground transition hover:bg-muted"
            >
              Back to activity
            </Link>
            <Link
              href={`/internal/review-queue?sourceSlug=${encodeURIComponent(data.source.slug)}&targetDate=${encodeURIComponent(data.reviewItem.targetDate)}`}
              className="inline-flex h-9 items-center rounded-md bg-primary px-3 text-[13px] font-medium text-primary-foreground transition hover:bg-primary/90"
            >
              Open review queue
            </Link>
          </div>
        </div>
      </section>

      <ReviewItemActionCard
        item={{
          id: data.reviewItem.id,
          status: data.reviewItem.status,
          sourceId: data.source.id,
          sourceSlug: data.source.slug,
          targetDate: data.reviewItem.targetDate,
          seedUrl: data.reviewItem.seedUrl,
          summary: data.reviewItem.summary,
          queueReason: data.reviewItem.queueReason,
          details: data.reviewItem.details,
        }}
      />

      <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
        {/* LEFT: guidance */}
        <div className="space-y-5">
          <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-foreground">What the reviewer should capture</h2>

            <div className="mt-4 space-y-4">
              <div className="rounded-md border border-border bg-muted/40 p-4">
                <div className="text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">
                  Summary
                </div>
                <p className="mt-2 text-sm leading-6 text-foreground">
                  {data.reviewItem.details.summary}
                </p>
              </div>

              <div className="rounded-md border border-border bg-muted/40 p-4">
                <div className="text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">
                  Rationale
                </div>
                <p className="mt-2 text-sm leading-6 text-foreground">
                  {data.reviewItem.details.rationale}
                </p>
              </div>

              <div className="rounded-md border border-border bg-muted/40 p-4">
                <div className="text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">
                  Recommended actions
                </div>
                <div className="mt-3 space-y-2 text-sm leading-6 text-foreground">
                  {data.reviewItem.details.recommendedActions.length ? (
                    data.reviewItem.details.recommendedActions.map((action) => (
                      <div
                        key={action}
                        className="rounded-md border border-border bg-card px-4 py-2.5"
                      >
                        {action}
                      </div>
                    ))
                  ) : (
                    <div className="text-muted-foreground">No recommended actions were stored.</div>
                  )}
                </div>
              </div>

              <div className="rounded-md border border-border bg-muted/40 p-4">
                <div className="text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">
                  Capture fields
                </div>
                <div className="mt-3 grid gap-3 md:grid-cols-2">
                  {data.reviewItem.details.captureFields.length ? (
                    data.reviewItem.details.captureFields.map((field) => (
                      <div
                        key={field.key}
                        className="rounded-md border border-border bg-card px-4 py-3 text-sm text-foreground"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-foreground">{field.label}</span>
                          {field.required ? (
                            <span className="rounded-full bg-info-soft px-2 py-0.5 text-[11px] font-semibold text-info">
                              Required
                            </span>
                          ) : null}
                        </div>
                        {field.helpText ? (
                          <p className="mt-2 text-[12.5px] leading-5 text-muted-foreground">
                            {field.helpText}
                          </p>
                        ) : null}
                      </div>
                    ))
                  ) : (
                    <div className="text-sm text-muted-foreground">
                      No capture fields were stored for this review item.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>

          <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-foreground">What would remove manual review</h2>
            <div className="mt-3 space-y-2">
              {data.reviewItem.details.unblockConditions.length ? (
                data.reviewItem.details.unblockConditions.map((condition) => (
                  <div
                    key={condition}
                    className="rounded-md border border-border bg-muted/40 px-4 py-3 text-sm leading-6 text-foreground"
                  >
                    {condition}
                  </div>
                ))
              ) : (
                <div className="rounded-md border border-dashed border-border bg-muted/40 px-4 py-8 text-center text-sm text-muted-foreground">
                  No unblock conditions were stored for this review item.
                </div>
              )}
            </div>
          </section>
        </div>

        {/* RIGHT: state + context */}
        <div className="space-y-5">
          <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-foreground">Decision state</h2>
            <dl className="mt-3 space-y-2.5 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Decision</dt>
                <dd className="font-medium text-foreground">
                  {reviewState.decision || "Not decided yet"}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Started</dt>
                <dd className="font-medium tabular-nums text-foreground">
                  {formatDateTime(reviewState.startedAt) || "Not started"}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Reviewed</dt>
                <dd className="font-medium tabular-nums text-foreground">
                  {formatDateTime(reviewState.reviewedAt) || "Still open"}
                </dd>
              </div>
            </dl>
            <div className="mt-3 border-t border-border pt-3">
              <div className="text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">
                Reviewer notes
              </div>
              <p className="mt-2 text-sm leading-6 text-foreground">
                {reviewState.reviewerNotes || "No reviewer notes have been saved yet."}
              </p>
            </div>
          </section>

          <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-foreground">Source context</h2>
            <dl className="mt-3 space-y-2.5 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Tracked source</dt>
                <dd className="text-right font-medium text-foreground">{data.source.name}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Category</dt>
                <dd className="font-medium text-foreground">{data.source.category}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Timezone</dt>
                <dd className="font-medium text-foreground">{data.source.timezone}</dd>
              </div>
            </dl>

            <div className="mt-3 border-t border-border pt-3">
              <div className="text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">
                Links
              </div>
              <div className="mt-2 flex flex-col gap-1.5 text-sm">
                {data.reviewItem.seedUrl ? (
                  <a
                    href={data.reviewItem.seedUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-primary hover:underline"
                  >
                    Open seed URL
                  </a>
                ) : null}
                <a
                  href={data.source.rootUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium text-primary hover:underline"
                >
                  Open source root URL
                </a>
                {data.reviewItem.details.seedUrls.map((url) => (
                  <a
                    key={url}
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="break-all text-[13px] text-primary hover:underline"
                  >
                    {url}
                  </a>
                ))}
              </div>
            </div>

            {data.reviewItem.details.includeKeywords.length ? (
              <div className="mt-3 border-t border-border pt-3">
                <div className="text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">
                  Include keywords
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {data.reviewItem.details.includeKeywords.map((item) => (
                    <span
                      key={item}
                      className="rounded-full bg-secondary px-2.5 py-0.5 text-[12px] font-medium text-muted-foreground"
                    >
                      {item}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}
          </section>

          <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-foreground">Published update</h2>
            {publishedUpdate?.slug ? (
              <div className="mt-3 rounded-md border border-border bg-muted/40 p-4 text-sm">
                <div className="font-semibold text-foreground">{publishedUpdate.title}</div>
                <p className="mt-1.5 leading-6 text-muted-foreground">
                  {publishedUpdate.summary || "No summary stored."}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-[12px] text-muted-foreground">
                  <span className="tabular-nums">{publishedUpdate.publishedDate}</span>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 font-semibold ${publishedUpdate.isPublic ? "bg-ok-soft text-ok" : "bg-secondary text-muted-foreground"}`}
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-current" />
                    {publishedUpdate.isPublic ? "Public" : "Private"}
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap gap-3">
                  <Link
                    href={`${base}/updates/${encodeURIComponent(publishedUpdate.slug)}`}
                    className="text-[13px] font-medium text-primary hover:underline"
                  >
                    Open update detail
                  </Link>
                  <a
                    href={publishedUpdate.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[13px] font-medium text-primary hover:underline"
                  >
                    Open source URL
                  </a>
                </div>
              </div>
            ) : (
              <div className="mt-3 rounded-md border border-dashed border-border bg-muted/40 px-4 py-8 text-center text-sm text-muted-foreground">
                This review item has not produced an update yet.
              </div>
            )}
          </section>

          <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-foreground">Other review items</h2>
            <div className="mt-3 space-y-2">
              {data.relatedReviewItems.length ? (
                data.relatedReviewItems.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-md border border-border bg-muted/40 px-4 py-3"
                  >
                    <Link
                      href={`${base}/review-items/${encodeURIComponent(item.id)}`}
                      className="text-sm font-medium text-foreground hover:text-primary"
                    >
                      {item.summary}
                    </Link>
                    <div className="mt-1 text-[12px] capitalize text-muted-foreground">
                      {item.status} · {item.priority} · target {item.targetDate}
                    </div>
                  </div>
                ))
              ) : (
                <div className="rounded-md border border-dashed border-border bg-muted/40 px-4 py-8 text-center text-sm text-muted-foreground">
                  No related review items were found.
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
