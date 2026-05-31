"use client";

import { type ReactNode, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ReviewQueueItemRecord } from "@/lib/review-queue";

type BadgeTone = "soft" | "info" | "warn" | "ok" | "danger";

const BADGE_TONE_CLASS: Record<BadgeTone, string> = {
  soft: "bg-secondary text-muted-foreground",
  info: "bg-info-soft text-info",
  warn: "bg-warn-soft text-warn",
  ok: "bg-ok-soft text-ok",
  danger: "bg-danger-soft text-danger",
};

function Badge({ tone = "soft", children }: { tone?: BadgeTone; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold",
        BADGE_TONE_CLASS[tone],
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {children}
    </span>
  );
}

function titleCase(value: string) {
  if (!value) {
    return "";
  }
  return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();
}

function statusMeta(status: string): { label: string; tone: BadgeTone } {
  switch (status) {
    case "resolved":
      return { label: "Resolved", tone: "ok" };
    case "dismissed":
      return { label: "Dismissed", tone: "soft" };
    case "reviewing":
      return { label: "Reviewing", tone: "info" };
    default:
      return { label: "Open", tone: "warn" };
  }
}

function priorityTone(priority: string): BadgeTone {
  const normalized = priority.toLowerCase();
  if (normalized.includes("high")) {
    return "danger";
  }
  if (normalized.includes("medium")) {
    return "warn";
  }
  return "soft";
}

const fieldClass =
  "h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20";
const textareaClass =
  "min-h-20 w-full rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20";
const labelClass =
  "block text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground";

export function ReviewQueueCard({ item }: { item: ReviewQueueItemRecord }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [expanded, setExpanded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [title, setTitle] = useState(item.details.reviewState.publishedUpdate?.title || "");
  const [sourceUrl, setSourceUrl] = useState(item.details.reviewState.publishedUpdate?.sourceUrl || item.seedUrl || item.details.seedUrls[0] || item.sourceRootUrl);
  const [publishedDate, setPublishedDate] = useState(item.details.reviewState.publishedUpdate?.publishedDate || item.targetDate);
  const [summary, setSummary] = useState(item.details.reviewState.publishedUpdate?.summary || "");
  const [bodyText, setBodyText] = useState("");
  const [label, setLabel] = useState(item.details.defaultLabel || "Manual Review");
  const [reviewerNotes, setReviewerNotes] = useState(item.details.reviewState.reviewerNotes || "");

  const canPublish = useMemo(
    () => Boolean(title.trim() && sourceUrl.trim() && publishedDate.trim() && summary.trim()),
    [publishedDate, sourceUrl, summary, title],
  );

  function submit(decision: "start_review" | "no_update" | "approve_publish" | "dismiss") {
    setError(null);
    setMessage(null);

    startTransition(async () => {
      const response = await fetch(`/api/internal/review-items/${encodeURIComponent(item.id)}/decision`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          reviewItemId: item.id,
          sourceId: item.sourceId,
          sourceSlug: item.sourceSlug,
          targetDate: item.targetDate,
          decision,
          title,
          sourceUrl,
          publishedDate,
          summary,
          bodyText,
          label,
          reviewerNotes,
        }),
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(typeof payload.error === "string" ? payload.error : "Review queue action failed.");
        return;
      }

      setMessage(typeof payload.message === "string" ? payload.message : "Saved.");
      router.refresh();
    });
  }

  const status = statusMeta(item.status);

  return (
    <article className="rounded-lg border border-border bg-card p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[12px] font-semibold uppercase tracking-[0.04em] text-muted-foreground">
              {item.sourceName}
            </span>
            <Badge tone={status.tone}>{status.label}</Badge>
            <Badge tone={priorityTone(item.priority)}>{titleCase(item.priority)}</Badge>
          </div>
          <h2 className="text-base font-semibold text-foreground">{item.summary}</h2>
          <p className="text-[13px] leading-6 text-muted-foreground">{item.details.rationale}</p>
        </div>
        <dl className="text-right text-[12px] text-muted-foreground">
          <div className="flex justify-end gap-2">
            <dt>Target date</dt>
            <dd className="font-medium tabular-nums text-foreground">{item.targetDate}</dd>
          </div>
          <div className="mt-1 flex justify-end gap-2">
            <dt>Created</dt>
            <dd className="font-medium tabular-nums text-foreground">
              {item.createdAt?.slice(0, 10) || "—"}
            </dd>
          </div>
          <div className="mt-1 flex justify-end gap-2">
            <dt>Digest</dt>
            <dd className="font-medium text-foreground">
              {item.details.digestEnabled ? "Enabled" : "Off"}
            </dd>
          </div>
          <button
            type="button"
            onClick={() => setExpanded((value) => !value)}
            className="mt-2 inline-flex h-8 items-center rounded-md border border-input bg-card px-3 text-[13px] font-medium text-foreground transition hover:bg-muted"
            aria-expanded={expanded}
          >
            {expanded ? "Close" : "Open & review"}
          </button>
        </dl>
      </div>

      {expanded ? (
      <div className="mt-5 grid gap-4 lg:grid-cols-[0.95fr_1.05fr]">
        {/* Guidance */}
        <div className="space-y-4 rounded-md border border-border bg-muted/40 p-4">
          <div>
            <p className="text-[13px] font-semibold text-foreground">What to do</p>
            <ul className="mt-2 space-y-1.5 text-[13px] leading-6 text-muted-foreground">
              {item.details.recommendedActions.map((action) => (
                <li key={action}>• {action}</li>
              ))}
            </ul>
          </div>

          <div>
            <p className="text-[13px] font-semibold text-foreground">Capture fields</p>
            <ul className="mt-2 space-y-1.5 text-[13px] leading-6 text-muted-foreground">
              {item.details.captureFields.map((field) => (
                <li key={field.key}>
                  <span className="font-medium text-foreground">{field.label}</span>
                  {field.required ? " (required)" : ""}
                  {field.helpText ? `: ${field.helpText}` : ""}
                </li>
              ))}
            </ul>
          </div>

          <div>
            <p className="text-[13px] font-semibold text-foreground">Source links</p>
            <div className="mt-2 space-y-1.5 text-[13px]">
              {item.details.seedUrls.map((url) => (
                <a
                  key={url}
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  className="block break-all text-primary underline-offset-4 hover:underline"
                >
                  {url}
                </a>
              ))}
            </div>
          </div>

          <div>
            <p className="text-[13px] font-semibold text-foreground">Upgrade path</p>
            <ul className="mt-2 space-y-1.5 text-[13px] leading-6 text-muted-foreground">
              {item.details.unblockConditions.map((condition) => (
                <li key={condition}>• {condition}</li>
              ))}
            </ul>
          </div>
        </div>

        {/* Decision form */}
        <div className="space-y-4 rounded-md border border-border p-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1.5">
              <span className={labelClass}>Title</span>
              <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Manual update title" className={fieldClass} />
            </label>
            <label className="space-y-1.5">
              <span className={labelClass}>Published date</span>
              <input type="date" value={publishedDate} onChange={(event) => setPublishedDate(event.target.value)} className={fieldClass} />
            </label>
          </div>

          <label className="space-y-1.5">
            <span className={labelClass}>Original link</span>
            <input value={sourceUrl} onChange={(event) => setSourceUrl(event.target.value)} placeholder="https://..." className={fieldClass} />
          </label>

          <label className="space-y-1.5">
            <span className={labelClass}>Label</span>
            <input value={label} onChange={(event) => setLabel(event.target.value)} placeholder="Manual Review" className={fieldClass} />
          </label>

          <label className="space-y-1.5">
            <span className={labelClass}>Summary</span>
            <textarea value={summary} onChange={(event) => setSummary(event.target.value)} placeholder="Summarize the manual finding in 1-3 sentences." className={textareaClass} />
          </label>

          <label className="space-y-1.5">
            <span className={labelClass}>Body text</span>
            <textarea value={bodyText} onChange={(event) => setBodyText(event.target.value)} placeholder="Optional longer note or captured post content." className={textareaClass} />
          </label>

          <label className="space-y-1.5">
            <span className={labelClass}>Reviewer notes</span>
            <textarea value={reviewerNotes} onChange={(event) => setReviewerNotes(event.target.value)} placeholder="Optional operator notes about the decision." className={textareaClass} />
          </label>

          {error ? (
            <p className="rounded-md border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>
          ) : null}
          {message ? (
            <p className="rounded-md border border-ok/40 bg-ok-soft px-3 py-2 text-sm text-ok">{message}</p>
          ) : null}

          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => submit("start_review")} disabled={isPending}>
              Start review
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => submit("no_update")} disabled={isPending}>
              Mark no update
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => submit("dismiss")} disabled={isPending}>
              Dismiss
            </Button>
            <Button type="button" size="sm" onClick={() => submit("approve_publish")} disabled={isPending || !canPublish}>
              Approve & publish
            </Button>
          </div>
        </div>
      </div>
      ) : null}
    </article>
  );
}
