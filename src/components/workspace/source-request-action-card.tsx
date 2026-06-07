"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { TRACKED_SOURCE_ADAPTER_OPTIONS } from "@/lib/monitoring";
import type { SourceRequestInboxItem } from "@/lib/workspace-inbox";

type SourceRequestActionCardProps = {
  item: SourceRequestInboxItem;
  workspaceSlug: string;
  trackedSourceOptions: Array<{
    id: string;
    name: string;
    slug: string;
  }>;
};

type Tone = "ok" | "soft" | "warn" | "info" | "danger";

const TONE_CLASS: Record<Tone, string> = {
  ok: "bg-ok-soft text-ok",
  soft: "bg-secondary text-muted-foreground",
  warn: "bg-warn-soft text-warn",
  info: "bg-info-soft text-info",
  danger: "bg-danger-soft text-danger",
};

function statusTone(status: string): Tone {
  switch (status) {
    case "implemented":
      return "ok";
    case "approved":
      return "info";
    case "rejected":
      return "danger";
    case "reviewing":
      return "warn";
    default:
      return "soft";
  }
}

const fieldClass =
  "h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20";
const labelClass =
  "block text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground";

export function SourceRequestActionCard({
  item,
  workspaceSlug,
  trackedSourceOptions,
}: SourceRequestActionCardProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [status, setStatus] = useState(item.status);
  const [reviewNotes, setReviewNotes] = useState(item.reviewNotes || "");
  const [trackedSourceId, setTrackedSourceId] = useState(item.trackedSourceId || "");
  const [draftSlug, setDraftSlug] = useState(item.suggestedSlug);
  const [draftAdapterType, setDraftAdapterType] = useState("manual");
  const [draftTimezone, setDraftTimezone] = useState("Asia/Kuala_Lumpur");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  function save() {
    setError(null);
    setMessage(null);

    startTransition(async () => {
      const response = await fetch(`/api/internal/source-submissions/${encodeURIComponent(item.id)}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          status,
          reviewNotes,
          trackedSourceId,
        }),
      });

      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(typeof payload.error === "string" ? payload.error : "Failed to update source request.");
        return;
      }

      setMessage("Source request updated.");
      router.refresh();
    });
  }

  function createTrackedSource() {
    setError(null);
    setMessage(null);

    startTransition(async () => {
      const response = await fetch(`/api/internal/source-submissions/${encodeURIComponent(item.id)}/tracked-source`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          slug: draftSlug,
          adapterType: draftAdapterType,
          timezone: draftTimezone,
          reviewNotes,
        }),
      });

      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(typeof payload.error === "string" ? payload.error : "Failed to create tracked source.");
        return;
      }

      setMessage("Tracked source draft created and linked.");
      router.refresh();
    });
  }

  return (
    <article className="rounded-lg border border-border bg-card p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${TONE_CLASS[statusTone(item.status)]}`}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-current" />
              {item.statusLabel}
            </span>
            <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[12px] font-medium text-muted-foreground">
              {item.requestedCategoryLabel}
            </span>
          </div>
          <div>
            <h2 className="text-base font-semibold text-foreground">{item.siteName}</h2>
            <a
              href={item.siteUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-1 block break-all text-sm text-primary underline-offset-4 hover:underline"
            >
              {item.siteUrl}
            </a>
          </div>
        </div>
        <dl className="space-y-1 text-[13px]">
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">Submitted</dt>
            <dd className="tabular-nums text-foreground">{item.createdAt.slice(0, 10)}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">Contact</dt>
            <dd className="text-foreground">{item.contactEmail || "Not provided"}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">Tracked source</dt>
            <dd className="text-foreground">{item.trackedSourceName || "Not linked yet"}</dd>
          </div>
        </dl>
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <div className="space-y-4 rounded-md border border-border bg-muted/40 p-4">
          <div>
            <p className="text-[13px] font-semibold text-foreground">Why this source matters</p>
            <p className="mt-2 text-sm leading-7 text-muted-foreground">{item.description}</p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1.5">
              <span className={labelClass}>Status</span>
              <select
                value={status}
                onChange={(event) => setStatus(event.target.value)}
                className={fieldClass}
              >
                <option value="new">New</option>
                <option value="reviewing">Reviewing</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
                <option value="implemented">Implemented</option>
              </select>
            </label>

            <label className="space-y-1.5">
              <span className={labelClass}>Link tracked source</span>
              <select
                value={trackedSourceId}
                onChange={(event) => setTrackedSourceId(event.target.value)}
                className={fieldClass}
              >
                <option value="">Not linked</option>
                {trackedSourceOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.name} ({option.slug})
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <div className="space-y-3 rounded-md border border-border p-4">
          <label className="space-y-1.5">
            <span className={labelClass}>Internal notes</span>
            <Textarea
              value={reviewNotes}
              onChange={(event) => setReviewNotes(event.target.value)}
              placeholder="Capture why this request is valuable, blocked, duplicated, or already implemented."
            />
          </label>

          {item.reviewedAt ? (
            <p className="text-[12px] tabular-nums text-muted-foreground">
              Last reviewed {item.reviewedAt.slice(0, 10)}
            </p>
          ) : null}

          {error ? (
            <p className="rounded-md border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>
          ) : null}
          {message ? (
            <p className="rounded-md border border-ok/40 bg-ok-soft px-3 py-2 text-sm text-ok">{message}</p>
          ) : null}

          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setStatus("reviewing")} disabled={isPending}>
              Mark reviewing
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => setStatus("approved")} disabled={isPending}>
              Mark approved
            </Button>
            <Button type="button" size="sm" onClick={save} disabled={isPending}>
              {isPending ? "Saving..." : "Save decision"}
            </Button>
          </div>
        </div>
      </div>

      <div className="mt-4 rounded-md border border-border bg-muted/40 p-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[13px] font-semibold text-foreground">Create tracked source draft</p>
            <p className="mt-1 max-w-2xl text-sm leading-7 text-muted-foreground">
              Use this when a request is ready to enter the source registry. The
              draft is created hidden and inactive by default, then linked back to
              this request.
            </p>
          </div>
          {item.trackedSourceName ? (
            <Link
              href={
                item.trackedSourceSlug
                  ? `/app/workspaces/${encodeURIComponent(workspaceSlug)}/tracked-sources/${encodeURIComponent(item.trackedSourceSlug)}`
                  : `/app/workspaces/${encodeURIComponent(workspaceSlug)}/tracked-sources`
              }
              className="text-[13px] font-medium text-primary underline-offset-4 hover:underline"
            >
              Linked: {item.trackedSourceName}
            </Link>
          ) : null}
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-3">
          <label className="space-y-1.5">
            <span className={labelClass}>Slug</span>
            <input
              value={draftSlug}
              onChange={(event) => setDraftSlug(event.target.value)}
              className={fieldClass}
              placeholder="new-source-slug"
            />
          </label>

          <label className="space-y-1.5">
            <span className={labelClass}>Adapter type</span>
            <select
              value={draftAdapterType}
              onChange={(event) => setDraftAdapterType(event.target.value)}
              className={fieldClass}
            >
              {TRACKED_SOURCE_ADAPTER_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5">
            <span className={labelClass}>Timezone</span>
            <input
              value={draftTimezone}
              onChange={(event) => setDraftTimezone(event.target.value)}
              className={fieldClass}
              placeholder="Asia/Kuala_Lumpur"
            />
          </label>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={createTrackedSource}
            disabled={isPending || Boolean(item.trackedSourceId)}
          >
            {isPending ? "Creating..." : "Create tracked source draft"}
          </Button>
          <p className="text-[12.5px] text-muted-foreground">
            New drafts start hidden and inactive until you publish them.
          </p>
        </div>
        {item.trackedSourceSlug ? (
          <div className="mt-3">
            <Link
              href={`/app/workspaces/${encodeURIComponent(workspaceSlug)}/tracked-sources/${encodeURIComponent(item.trackedSourceSlug)}`}
              className="text-[13px] font-medium text-primary underline-offset-4 hover:underline"
            >
              Open linked tracked source
            </Link>
          </div>
        ) : null}
      </div>
    </article>
  );
}
