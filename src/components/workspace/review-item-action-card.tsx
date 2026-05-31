"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import type { ReviewItemDetails } from "@/lib/review-queue";

type ReviewItemActionCardProps = {
  item: {
    id: string;
    status: string;
    sourceId: string;
    sourceSlug: string;
    targetDate: string;
    seedUrl: string;
    summary: string;
    queueReason: string;
    details: ReviewItemDetails;
  };
};

const fieldClass =
  "h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20";
const textareaClass =
  "w-full rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20";
const labelClass =
  "block text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground";

export function ReviewItemActionCard({ item }: ReviewItemActionCardProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [title, setTitle] = useState(item.details.reviewState.publishedUpdate?.title || "");
  const [sourceUrl, setSourceUrl] = useState(
    item.details.reviewState.publishedUpdate?.sourceUrl || item.seedUrl || item.details.seedUrls[0] || item.details.sourceRootUrl,
  );
  const [publishedDate, setPublishedDate] = useState(
    item.details.reviewState.publishedUpdate?.publishedDate || item.targetDate,
  );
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

  return (
    <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-foreground">Decide this review item</h2>
          <p className="mt-1 max-w-3xl text-[12.5px] leading-6 text-muted-foreground">
            Update the review state here instead of returning to the queue. Approve and publish
            creates or refreshes the linked internal update.
          </p>
        </div>
        <dl className="rounded-md border border-border bg-muted/40 px-4 py-3 text-right text-[12px] text-muted-foreground">
          <div className="capitalize">Status: {item.status}</div>
          <div className="mt-1 tabular-nums">Target: {item.targetDate}</div>
          <div className="mt-1">Reason: {item.queueReason}</div>
        </dl>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[0.96fr_1.04fr]">
        {/* Guidance */}
        <div className="space-y-4 rounded-md border border-border bg-muted/40 p-4">
          <div>
            <p className={labelClass}>What to do</p>
            <div className="mt-2 space-y-1.5 text-sm leading-6 text-foreground">
              {item.details.recommendedActions.length ? (
                item.details.recommendedActions.map((action) => <div key={action}>· {action}</div>)
              ) : (
                <div className="text-muted-foreground">No recommended actions were stored.</div>
              )}
            </div>
          </div>

          <div className="border-t border-border pt-3">
            <p className={labelClass}>Capture fields</p>
            <div className="mt-2 space-y-1.5 text-sm leading-6 text-foreground">
              {item.details.captureFields.length ? (
                item.details.captureFields.map((field) => (
                  <div key={field.key}>
                    <span className="font-medium text-foreground">{field.label}</span>
                    {field.required ? " (required)" : ""}
                    {field.helpText ? `: ${field.helpText}` : ""}
                  </div>
                ))
              ) : (
                <div className="text-muted-foreground">No capture fields were stored.</div>
              )}
            </div>
          </div>

          <div className="border-t border-border pt-3">
            <p className={labelClass}>Seed links</p>
            <div className="mt-2 space-y-1.5 text-sm">
              {item.details.seedUrls.length ? (
                item.details.seedUrls.map((url) => (
                  <a
                    key={url}
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="block break-all text-primary underline-offset-4 hover:underline"
                  >
                    {url}
                  </a>
                ))
              ) : (
                <div className="text-muted-foreground">No seed URLs were stored.</div>
              )}
            </div>
          </div>
        </div>

        {/* Form */}
        <div className="space-y-4 rounded-md border border-border p-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1.5">
              <span className={labelClass}>Title</span>
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Manual update title"
                className={fieldClass}
              />
            </label>
            <label className="space-y-1.5">
              <span className={labelClass}>Published date</span>
              <input
                type="date"
                value={publishedDate}
                onChange={(event) => setPublishedDate(event.target.value)}
                className={fieldClass}
              />
            </label>
          </div>

          <label className="space-y-1.5">
            <span className={labelClass}>Original link</span>
            <input
              value={sourceUrl}
              onChange={(event) => setSourceUrl(event.target.value)}
              placeholder="https://..."
              className={fieldClass}
            />
          </label>

          <label className="space-y-1.5">
            <span className={labelClass}>Label</span>
            <input
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              placeholder="Manual Review"
              className={fieldClass}
            />
          </label>

          <label className="space-y-1.5">
            <span className={labelClass}>Summary</span>
            <textarea
              value={summary}
              onChange={(event) => setSummary(event.target.value)}
              placeholder="Summarize the manual finding in 1-3 sentences."
              rows={3}
              className={textareaClass}
            />
          </label>

          <label className="space-y-1.5">
            <span className={labelClass}>Body text</span>
            <textarea
              value={bodyText}
              onChange={(event) => setBodyText(event.target.value)}
              placeholder="Optional longer note or captured post content."
              rows={3}
              className={textareaClass}
            />
          </label>

          <label className="space-y-1.5">
            <span className={labelClass}>Reviewer notes</span>
            <textarea
              value={reviewerNotes}
              onChange={(event) => setReviewerNotes(event.target.value)}
              placeholder="Optional operator notes about the decision."
              rows={2}
              className={textareaClass}
            />
          </label>

          {error ? (
            <p className="rounded-md border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-danger">
              {error}
            </p>
          ) : null}
          {message ? (
            <p className="rounded-md border border-ok/40 bg-ok-soft px-3 py-2 text-sm text-ok">
              {message}
            </p>
          ) : null}

          <div className="flex flex-wrap gap-3">
            <Button type="button" variant="outline" onClick={() => submit("start_review")} disabled={isPending}>
              Start review
            </Button>
            <Button type="button" variant="outline" onClick={() => submit("no_update")} disabled={isPending}>
              Mark no update
            </Button>
            <Button type="button" variant="outline" onClick={() => submit("dismiss")} disabled={isPending}>
              Dismiss
            </Button>
            <Button type="button" onClick={() => submit("approve_publish")} disabled={isPending || !canPublish}>
              Approve and publish
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
