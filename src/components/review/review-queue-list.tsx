"use client";

import { ReviewQueueCard } from "@/components/review/review-queue-card";
import { PaginatedList } from "@/components/ui/pagination";
import type { ReviewQueueItemRecord } from "@/lib/review-queue";

export function ReviewQueueList({ items }: { items: ReviewQueueItemRecord[] }) {
  return (
    <PaginatedList
      initialPageSize={20}
      items={items.map((item) => (
        <ReviewQueueCard key={item.id} item={item} />
      ))}
      emptyState={
        <div className="rounded-lg border border-dashed border-border bg-card px-6 py-16 text-center text-sm text-muted-foreground">
          No review items matched the current filters.
        </div>
      }
    />
  );
}
