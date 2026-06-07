import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";

import { getWorkspaceTrackedSourceRunDetail } from "@/lib/monitoring-service";
import { requireWorkspaceAccess } from "@/lib/workspaces";

export const metadata: Metadata = {
  title: "Source run detail",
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

function formatDateTime(value: string | null | undefined) {
  return value ? value.slice(0, 19).replace("T", " ") : "—";
}

export default async function WorkspaceTrackedSourceRunDetailPage({
  params,
}: {
  params: Promise<{ workspaceSlug: string; sourceSlug: string; runId: string }>;
}) {
  const { workspaceSlug, sourceSlug, runId } = await params;
  await requireWorkspaceAccess({
    workspaceSlug,
    callbackUrl: `/app/workspaces/${encodeURIComponent(workspaceSlug)}/tracked-sources/${encodeURIComponent(sourceSlug)}/runs/${encodeURIComponent(runId)}`,
  });

  const data = await getWorkspaceTrackedSourceRunDetail(sourceSlug, runId);
  if (!data) {
    notFound();
  }

  const base = `/app/workspaces/${encodeURIComponent(workspaceSlug)}/tracked-sources/${encodeURIComponent(data.source.slug)}`;
  const meta = runMeta(data.run.status);

  const counts = [
    { label: "Normalized", value: data.run.normalizedCount },
    { label: "Inserted", value: data.run.insertedCount },
    { label: "Updated", value: data.run.updatedCount },
    { label: "Review items", value: data.run.reviewItemCount },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[12px] font-medium text-muted-foreground">Source run</p>
            <h1 className="mt-1 truncate text-2xl font-semibold tracking-tight text-foreground">
              {data.source.name}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${meta.badge}`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-current" />
                {meta.label}
              </span>
              <span className="text-sm text-muted-foreground">
                Target date{" "}
                <span className="font-medium tabular-nums text-foreground">
                  {data.run.targetDate}
                </span>{" "}
                via {data.run.adapterName}
              </span>
            </div>
          </div>
          <Link
            href={`${base}/activity#runs`}
            className="inline-flex h-9 items-center rounded-md border border-input bg-card px-3 text-[13px] font-medium text-foreground transition hover:bg-muted"
          >
            Back to activity
          </Link>
        </div>

        <dl className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {counts.map((item) => (
            <div key={item.label} className="rounded-md border border-border bg-muted/40 px-3 py-2.5">
              <dt className="text-[12px] text-muted-foreground">{item.label}</dt>
              <dd className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">
                {item.value}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
        {/* LEFT: facts + notes */}
        <div className="space-y-5">
          <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-foreground">Run facts</h2>
            <dl className="mt-3 grid gap-2.5 text-sm sm:grid-cols-2">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Attempts</dt>
                <dd className="font-medium tabular-nums text-foreground">{data.run.attemptCount}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Fetched candidates</dt>
                <dd className="font-medium tabular-nums text-foreground">{data.run.fetchedCount}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Duration</dt>
                <dd className="font-medium tabular-nums text-foreground">
                  {(data.run.durationMs / 1000).toFixed(1)}s
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Automation level</dt>
                <dd className="font-medium text-foreground">
                  {data.run.automationLevel || "Not set"}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Started</dt>
                <dd className="font-medium tabular-nums text-foreground">
                  {formatDateTime(data.run.startedAt)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Finished</dt>
                <dd className="font-medium tabular-nums text-foreground">
                  {formatDateTime(data.run.finishedAt)}
                </dd>
              </div>
            </dl>
            {data.run.errorClass ? (
              <div className="mt-3 rounded-md border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-danger">
                Error: {data.run.errorClass}
              </div>
            ) : null}
          </section>

          <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-foreground">Adapter notes</h2>
            <div className="mt-3 space-y-2">
              {data.run.notes.length ? (
                data.run.notes.map((note) => (
                  <div
                    key={note}
                    className="rounded-md border border-border bg-muted/40 px-4 py-3 text-sm leading-6 text-foreground"
                  >
                    {note}
                  </div>
                ))
              ) : (
                <div className="rounded-md border border-dashed border-border bg-muted/40 px-4 py-8 text-center text-sm text-muted-foreground">
                  No adapter notes were stored for this run.
                </div>
              )}
            </div>
          </section>
        </div>

        {/* RIGHT: related artifacts */}
        <div className="space-y-5">
          <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-foreground">Related updates</h2>
            <p className="mt-1 text-[12.5px] text-muted-foreground">
              Updates matching this run&apos;s target date.
            </p>
            <div className="mt-3 space-y-2">
              {data.relatedArtifacts.updates.length ? (
                data.relatedArtifacts.updates.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-md border border-border bg-muted/40 px-4 py-3"
                  >
                    <Link
                      href={`${base}/updates/${encodeURIComponent(item.slug)}`}
                      className="text-sm font-medium text-foreground hover:text-primary"
                    >
                      {item.title}
                    </Link>
                    <div className="mt-1 text-[12px] text-muted-foreground">
                      {item.isPublic ? "Public" : "Private"} · created {item.createdAt.slice(0, 10)}
                    </div>
                  </div>
                ))
              ) : (
                <div className="rounded-md border border-dashed border-border bg-muted/40 px-4 py-8 text-center text-sm text-muted-foreground">
                  No updates match this run&apos;s target date.
                </div>
              )}
            </div>
          </section>

          <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-foreground">Related review items</h2>
            <p className="mt-1 text-[12.5px] text-muted-foreground">
              This run queued {data.run.reviewItemCount} review item
              {data.run.reviewItemCount === 1 ? "" : "s"}.
            </p>
            <div className="mt-3 space-y-2">
              {data.relatedArtifacts.reviewItems.length ? (
                data.relatedArtifacts.reviewItems.map((item) => (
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
                      {item.status} · created {item.createdAt.slice(0, 10)}
                    </div>
                  </div>
                ))
              ) : (
                <div className="rounded-md border border-dashed border-border bg-muted/40 px-4 py-8 text-center text-sm text-muted-foreground">
                  No review rows match this run&apos;s target date.
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
