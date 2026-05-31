"use client";

import { useState } from "react";

import { ReviewQueueCard } from "@/components/review/review-queue-card";
import type { ReviewQueueItemRecord } from "@/lib/review-queue";

const PAGE_SIZE = 25;

export function ReviewQueueList({ items }: { items: ReviewQueueItemRecord[] }) {
  const [visible, setVisible] = useState(PAGE_SIZE);

  if (!items.length) {
    return (
      <div className="rounded-lg border border-dashed border-border bg-card px-6 py-16 text-center text-sm text-muted-foreground">
        No review items matched the current filters.
      </div>
    );
  }

  const shown = items.slice(0, visible);
  const remaining = items.length - shown.length;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between text-[13px] text-muted-foreground">
        <span className="tabular-nums">
          Showing {shown.length} of {items.length}
        </span>
      </div>

      <div className="space-y-3">
        {shown.map((item) => (
          <ReviewQueueCard key={item.id} item={item} />
        ))}
      </div>

      {remaining > 0 ? (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => setVisible((value) => value + PAGE_SIZE)}
            className="inline-flex h-10 items-center rounded-md border border-input bg-card px-4 text-[13px] font-medium text-foreground transition hover:bg-muted"
          >
            Load {Math.min(PAGE_SIZE, remaining)} more
          </button>
        </div>
      ) : null}
    </div>
  );
}
