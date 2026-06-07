"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { FeedbackInboxItem } from "@/lib/workspace-inbox";

type FeedbackActionCardProps = {
  item: FeedbackInboxItem;
};

type Tone = "ok" | "soft" | "warn" | "info";

const TONE_CLASS: Record<Tone, string> = {
  ok: "bg-ok-soft text-ok",
  soft: "bg-secondary text-muted-foreground",
  warn: "bg-warn-soft text-warn",
  info: "bg-info-soft text-info",
};

function statusTone(status: string): Tone {
  switch (status) {
    case "resolved":
      return "ok";
    case "dismissed":
      return "soft";
    case "reviewing":
      return "warn";
    default:
      return "info";
  }
}

const fieldClass =
  "h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20";
const labelClass =
  "block text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground";

export function FeedbackActionCard({ item }: FeedbackActionCardProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [status, setStatus] = useState(item.status);
  const [adminNotes, setAdminNotes] = useState(item.adminNotes || "");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  function save() {
    setError(null);
    setMessage(null);

    startTransition(async () => {
      const response = await fetch(`/api/internal/feedback/${encodeURIComponent(item.id)}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          status,
          adminNotes,
        }),
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(typeof payload.error === "string" ? payload.error : "Failed to update feedback item.");
        return;
      }

      setMessage("Feedback item updated.");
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
              {item.typeLabel}
            </span>
          </div>
          <p className="max-w-3xl text-sm leading-7 text-foreground">{item.message}</p>
        </div>
        <dl className="space-y-1 text-[13px]">
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">Submitted</dt>
            <dd className="tabular-nums text-foreground">{item.createdAt.slice(0, 10)}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">Email</dt>
            <dd className="text-foreground">{item.email || "Not provided"}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">Page</dt>
            <dd className="max-w-[220px] truncate text-foreground">
              {item.page || "Not attached"}
            </dd>
          </div>
        </dl>
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <div className="space-y-3 rounded-md border border-border bg-muted/40 p-4">
          <label className="space-y-1.5">
            <span className={labelClass}>Status</span>
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value)}
              className={fieldClass}
            >
              <option value="new">New</option>
              <option value="reviewing">Reviewing</option>
              <option value="resolved">Resolved</option>
              <option value="dismissed">Dismissed</option>
            </select>
          </label>

          <p className="rounded-md border border-border bg-card p-3 text-[13px] leading-6 text-muted-foreground">
            {item.page
              ? `Attached to ${item.page}, so this can be traced back to a specific workflow or screen.`
              : "No page URL was attached. Triage relies on the feedback type and message content."}
          </p>
        </div>

        <div className="space-y-3 rounded-md border border-border p-4">
          <label className="space-y-1.5">
            <span className={labelClass}>Internal notes</span>
            <Textarea
              value={adminNotes}
              onChange={(event) => setAdminNotes(event.target.value)}
              placeholder="Capture what we learned, what changed, or why this item can be closed."
            />
          </label>

          {item.resolvedAt ? (
            <p className="text-[12px] tabular-nums text-muted-foreground">
              Last resolved {item.resolvedAt.slice(0, 10)}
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
            <Button type="button" variant="outline" size="sm" onClick={() => setStatus("resolved")} disabled={isPending}>
              Mark resolved
            </Button>
            <Button type="button" size="sm" onClick={save} disabled={isPending}>
              {isPending ? "Saving..." : "Save decision"}
            </Button>
          </div>
        </div>
      </div>
    </article>
  );
}
