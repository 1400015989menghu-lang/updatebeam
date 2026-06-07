"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";

type SyncRetryButtonProps = {
  workspaceSlug: string;
  documentId: string;
};

export function SyncRetryButton({
  workspaceSlug,
  documentId,
}: SyncRetryButtonProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function retry() {
    setMessage(null);
    setError(null);

    startTransition(async () => {
      const response = await fetch(
        `/api/workspaces/${encodeURIComponent(workspaceSlug)}/finance/documents/${encodeURIComponent(documentId)}/sync-sql`,
        {
          method: "POST",
        },
      );
      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(
          typeof payload.error === "string"
            ? payload.error
            : "Sync retry failed. Open the document to review the details.",
        );
        return;
      }

      setMessage(
        typeof payload.result?.sqlDocNo === "string"
          ? `Sync re-started. Posted as ${payload.result.sqlDocNo}.`
          : "Sync re-started.",
      );
      router.refresh();
    });
  }

  return (
    <div className="space-y-1.5">
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={retry}
        disabled={isPending}
      >
        {isPending ? "Retrying…" : "Retry sync"}
      </Button>
      {message ? (
        <div className="text-[12px] font-medium text-ok">{message}</div>
      ) : null}
      {error ? (
        <div className="text-[12px] font-medium text-danger">{error}</div>
      ) : null}
    </div>
  );
}
