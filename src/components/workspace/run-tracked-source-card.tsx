"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";

type RunTrackedSourceCardProps = {
  slug: string;
  workspaceSlug: string;
  latestRecordedRun: {
    id: string;
    targetDate: string;
    status: string;
    finishedAt: string;
  } | null;
  lastSuccessfulRunAt: string | null;
};

type RunSummary = {
  source: {
    slug: string;
    adapter: string;
    status: string;
    normalizedCount: number;
    insertedCount: number;
    updatedCount: number;
    reviewCount: number;
    reviewInsertedCount: number;
  } | null;
  totals: {
    processedSources: number;
    insertedCount: number;
    updatedCount: number;
    reviewCount: number;
    reviewInsertedCount: number;
  } | null;
};

type RunArtifacts = {
  newUpdates: Array<{
    id: string;
    slug: string;
    title: string;
    isPublic: boolean;
    createdAt: string;
  }>;
  latestUpdates: Array<{
    id: string;
    slug: string;
    title: string;
    isPublic: boolean;
    createdAt: string;
  }>;
  newReviewItems: Array<{
    id: string;
    summary: string;
    status: string;
    createdAt: string;
  }>;
  latestReviewItems: Array<{
    id: string;
    summary: string;
    status: string;
    createdAt: string;
  }>;
};

const RUN_STATUS_META: Record<string, { label: string; badge: string }> = {
  success: { label: "Succeeded", badge: "bg-ok-soft text-ok" },
  review_required: { label: "Review required", badge: "bg-warn-soft text-warn" },
  failed: { label: "Failed", badge: "bg-danger-soft text-danger" },
  timeout: { label: "Timed out", badge: "bg-danger-soft text-danger" },
  empty: { label: "No items", badge: "bg-secondary text-muted-foreground" },
  skipped: { label: "Skipped", badge: "bg-secondary text-muted-foreground" },
  completed: { label: "Completed", badge: "bg-ok-soft text-ok" },
};

function runMeta(status: string) {
  return (
    RUN_STATUS_META[status] || {
      label: status.replace(/_/g, " "),
      badge: "bg-secondary text-muted-foreground",
    }
  );
}

function defaultTargetDate() {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

function formatDateLabel(value: string | null) {
  if (!value) {
    return "Not recorded yet";
  }

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toISOString().slice(0, 10);
}

function buildPersistNotice(
  recordedRun: RunTrackedSourceCardProps["latestRecordedRun"],
  nextArtifacts: RunArtifacts | null,
  nextSummary: RunSummary | null,
) {
  const status = nextSummary?.source?.status || recordedRun?.status || "completed";
  const label = runMeta(status).label.toLowerCase();
  const updateCount = nextArtifacts?.newUpdates.length || nextArtifacts?.latestUpdates.length || 0;
  const reviewCount = nextArtifacts?.newReviewItems.length || nextArtifacts?.latestReviewItems.length || 0;

  if (!updateCount && !reviewCount) {
    return `Run ${label}. No matching updates or review items were detected for this target date.`;
  }

  return `Run ${label}. Review the latest recorded run and the linked items below.`;
}

function primaryUpdates(artifacts: RunArtifacts | null) {
  if (!artifacts) {
    return [];
  }

  return artifacts.newUpdates.length ? artifacts.newUpdates : artifacts.latestUpdates;
}

function primaryReviewItems(artifacts: RunArtifacts | null) {
  if (!artifacts) {
    return [];
  }

  return artifacts.newReviewItems.length ? artifacts.newReviewItems : artifacts.latestReviewItems;
}

const fieldClass =
  "h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20";
const labelClass =
  "block text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground";

export function RunTrackedSourceCard({
  slug,
  workspaceSlug,
  latestRecordedRun,
  lastSuccessfulRunAt,
}: RunTrackedSourceCardProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [dryRun, setDryRun] = useState(true);
  const [confirmPersist, setConfirmPersist] = useState(false);
  const [targetDate, setTargetDate] = useState(defaultTargetDate());
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<RunSummary | null>(null);
  const [persistNotice, setPersistNotice] = useState<string | null>(null);
  const [latestRun, setLatestRun] = useState(latestRecordedRun);
  const [artifacts, setArtifacts] = useState<RunArtifacts | null>(null);

  useEffect(() => {
    setLatestRun(latestRecordedRun);
  }, [latestRecordedRun]);

  const highlightedUpdates = primaryUpdates(artifacts);
  const highlightedReviewItems = primaryReviewItems(artifacts);
  const base = `/app/workspaces/${encodeURIComponent(workspaceSlug)}/tracked-sources/${encodeURIComponent(slug)}`;

  function runSource() {
    setError(null);
    setSummary(null);
    setPersistNotice(null);
    setArtifacts(null);

    startTransition(async () => {
      const response = await fetch(`/api/internal/tracked-sources/${encodeURIComponent(slug)}/run`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          dryRun,
          confirmPersist,
          targetDate,
          maxListPages: 1,
          maxDetailPages: 1,
          timeoutSeconds: 30,
        }),
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(typeof payload.error === "string" ? payload.error : "Failed to run source check.");
        return;
      }

      const nextSummary = (payload.summary as RunSummary | undefined) || null;
      setSummary(nextSummary);

      if (!dryRun) {
        const recordedRun = (payload.recordedRun as RunTrackedSourceCardProps["latestRecordedRun"] | undefined) || null;
        const nextArtifacts = (payload.artifacts as RunArtifacts | undefined) || null;
        if (recordedRun) {
          setLatestRun(recordedRun);
        }
        setArtifacts(nextArtifacts);
        setPersistNotice(buildPersistNotice(recordedRun, nextArtifacts, nextSummary));
        router.refresh();
      } else {
        setPersistNotice("Dry run completed. No data was written. Review the result summary below.");
      }
    });
  }

  return (
    <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
      <div>
        <h2 className="text-sm font-semibold text-foreground">Run source check now</h2>
        <p className="mt-1 max-w-3xl text-[12.5px] leading-6 text-muted-foreground">
          Trigger the crawl for just this source. The default is a safe dry run that does not write
          any runs, updates, or review items.
        </p>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-[220px_1fr]">
        <label className="space-y-1.5">
          <span className={labelClass}>Target date</span>
          <input
            type="date"
            value={targetDate}
            onChange={(event) => setTargetDate(event.target.value)}
            className={fieldClass}
          />
        </label>
        <label className="flex items-center gap-2.5 self-end rounded-md border border-border bg-muted/40 px-4 py-2.5 text-sm font-medium text-foreground">
          <input
            type="checkbox"
            checked={dryRun}
            onChange={(event) => {
              const nextDryRun = event.target.checked;
              setDryRun(nextDryRun);
              if (nextDryRun) {
                setConfirmPersist(false);
              }
            }}
            className="size-4 rounded border border-input"
          />
          Dry run only (no data written)
        </label>
      </div>

      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <div className="rounded-md border border-border bg-muted/40 px-4 py-3">
          <div className={labelClass}>Latest recorded run</div>
          {latestRun ? (
            <div className="mt-2 space-y-1.5 text-sm text-muted-foreground">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${runMeta(latestRun.status).badge}`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-current" />
                {runMeta(latestRun.status).label}
              </span>
              <div className="tabular-nums">Target date {latestRun.targetDate}</div>
              <div className="tabular-nums">Finished {formatDateLabel(latestRun.finishedAt)}</div>
              <Link
                href={`${base}/runs/${encodeURIComponent(latestRun.id)}`}
                className="inline-flex pt-1 text-[13px] font-medium text-primary hover:underline"
              >
                Open latest run
              </Link>
            </div>
          ) : (
            <div className="mt-2 text-sm text-muted-foreground">No runs have been recorded yet.</div>
          )}
        </div>

        <div className="rounded-md border border-border bg-muted/40 px-4 py-3">
          <div className={labelClass}>Last successful run</div>
          <div className="mt-2 text-sm font-semibold tabular-nums text-foreground">
            {formatDateLabel(lastSuccessfulRunAt)}
          </div>
          <div className="mt-1 text-[12px] text-muted-foreground">
            From the tracked source registry.
          </div>
        </div>
      </div>

      {!dryRun ? (
        <div className="mt-4 rounded-md border border-warn/40 bg-warn-soft p-4">
          <label className="flex items-start gap-2.5 text-sm font-medium text-warn">
            <input
              type="checkbox"
              checked={confirmPersist}
              onChange={(event) => setConfirmPersist(event.target.checked)}
              className="mt-0.5 size-4 rounded border border-warn/50"
            />
            <span>
              I understand this run can write new runs, updates, and review queue rows to the live
              database.
            </span>
          </label>
        </div>
      ) : null}

      <div className="mt-4 flex flex-wrap gap-3">
        <Button type="button" onClick={runSource} disabled={isPending || (!dryRun && !confirmPersist)}>
          {isPending ? "Running…" : dryRun ? "Run dry check" : "Run and persist"}
        </Button>
      </div>

      {error ? (
        <p className="mt-4 rounded-md border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      ) : null}

      {persistNotice ? (
        <p className="mt-4 rounded-md border border-ok/40 bg-ok-soft px-3 py-2 text-sm text-ok">
          {persistNotice}
        </p>
      ) : null}

      {summary?.source ? (
        <dl className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-5">
          <div className="rounded-md border border-border bg-muted/40 px-3 py-2.5">
            <dt className="text-[12px] text-muted-foreground">Status</dt>
            <dd className="mt-1">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${runMeta(summary.source.status).badge}`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-current" />
                {runMeta(summary.source.status).label}
              </span>
            </dd>
          </div>
          {[
            { label: "Normalized", value: summary.source.normalizedCount },
            { label: "Inserted", value: summary.source.insertedCount },
            { label: "Updated", value: summary.source.updatedCount },
            { label: "Review items", value: summary.source.reviewCount },
          ].map((item) => (
            <div key={item.label} className="rounded-md border border-border bg-muted/40 px-3 py-2.5">
              <dt className="text-[12px] text-muted-foreground">{item.label}</dt>
              <dd className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">
                {item.value}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}

      {persistNotice && (latestRun || highlightedUpdates.length || highlightedReviewItems.length) ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {latestRun ? (
            <Link
              href={`${base}/runs/${encodeURIComponent(latestRun.id)}`}
              className="inline-flex h-9 items-center rounded-md bg-primary px-3 text-[13px] font-medium text-primary-foreground transition hover:bg-primary/90"
            >
              Open latest run detail
            </Link>
          ) : null}
          {highlightedUpdates[0] ? (
            <Link
              href={`${base}/updates/${encodeURIComponent(highlightedUpdates[0].slug)}`}
              className="inline-flex h-9 items-center rounded-md border border-input bg-card px-3 text-[13px] font-medium text-foreground transition hover:bg-muted"
            >
              Open first update
            </Link>
          ) : null}
          {highlightedReviewItems[0] ? (
            <Link
              href={`${base}/review-items/${encodeURIComponent(highlightedReviewItems[0].id)}`}
              className="inline-flex h-9 items-center rounded-md border border-input bg-card px-3 text-[13px] font-medium text-foreground transition hover:bg-muted"
            >
              Open first review item
            </Link>
          ) : null}
        </div>
      ) : null}

      {artifacts ? (
        <div className="mt-4 grid gap-4 xl:grid-cols-2">
          <div className="rounded-md border border-border bg-muted/40 px-4 py-3">
            <div className={labelClass}>Updates from this run</div>
            <div className="mt-3 space-y-2">
              {(artifacts.newUpdates.length ? artifacts.newUpdates : artifacts.latestUpdates).length ? (
                (artifacts.newUpdates.length ? artifacts.newUpdates : artifacts.latestUpdates).map((item) => (
                  <div key={item.id} className="rounded-md border border-border bg-card px-3 py-2.5 text-sm">
                    <div className="font-medium text-foreground">{item.title}</div>
                    <div className="mt-1 text-[12px] text-muted-foreground">
                      {artifacts.newUpdates.length ? "New" : "Latest match"} · {item.isPublic ? "Public" : "Private"} · {formatDateLabel(item.createdAt)}
                    </div>
                    <Link
                      href={`${base}/updates/${encodeURIComponent(item.slug)}`}
                      className="mt-1.5 inline-flex text-[13px] font-medium text-primary hover:underline"
                    >
                      Open update
                    </Link>
                  </div>
                ))
              ) : (
                <div className="rounded-md border border-dashed border-border bg-card px-3 py-6 text-center text-sm text-muted-foreground">
                  No updates were detected for this run.
                </div>
              )}
            </div>
          </div>

          <div className="rounded-md border border-border bg-muted/40 px-4 py-3">
            <div className={labelClass}>Review items from this run</div>
            <div className="mt-3 space-y-2">
              {(artifacts.newReviewItems.length ? artifacts.newReviewItems : artifacts.latestReviewItems).length ? (
                (artifacts.newReviewItems.length ? artifacts.newReviewItems : artifacts.latestReviewItems).map((item) => (
                  <div key={item.id} className="rounded-md border border-border bg-card px-3 py-2.5 text-sm">
                    <div className="font-medium text-foreground">{item.summary}</div>
                    <div className="mt-1 text-[12px] capitalize text-muted-foreground">
                      {artifacts.newReviewItems.length ? "New" : "Latest match"} · {item.status} · {formatDateLabel(item.createdAt)}
                    </div>
                    <Link
                      href={`${base}/review-items/${encodeURIComponent(item.id)}`}
                      className="mt-1.5 inline-flex text-[13px] font-medium text-primary hover:underline"
                    >
                      Open review item
                    </Link>
                  </div>
                ))
              ) : (
                <div className="rounded-md border border-dashed border-border bg-card px-3 py-6 text-center text-sm text-muted-foreground">
                  No review items were detected for this run.
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
