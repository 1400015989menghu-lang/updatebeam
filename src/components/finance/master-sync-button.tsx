"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";

type MasterSyncButtonProps = {
  workspaceSlug: string;
  disabled?: boolean;
  label?: string;
};

export function MasterSyncButton({
  workspaceSlug,
  disabled = false,
  label = "Sync from SQL",
}: MasterSyncButtonProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  function triggerSync() {
    setError(null);
    setSuccess(null);

    startTransition(async () => {
      const response = await fetch(
        `/api/workspaces/${encodeURIComponent(workspaceSlug)}/finance/master-sync`,
        {
          method: "POST",
        },
      );
      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(
          typeof payload.error === "string"
            ? payload.error
            : "Failed to sync SQL master data.",
        );
        return;
      }

      setSuccess("SQL master data updated.");
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col items-end gap-1.5">
      <Button
        type="button"
        size="sm"
        onClick={triggerSync}
        disabled={disabled || isPending}
      >
        {isPending ? "Syncing…" : label}
      </Button>
      {disabled ? (
        <p className="text-[12px] text-muted-foreground">
          Connect an SQL accounting system to enable syncing.
        </p>
      ) : null}
      {error ? (
        <p className="rounded-md border border-danger/40 bg-danger-soft px-2.5 py-1 text-[12px] text-danger">
          {error}
        </p>
      ) : null}
      {success ? (
        <p className="rounded-md border border-ok/40 bg-ok-soft px-2.5 py-1 text-[12px] text-ok">
          {success}
        </p>
      ) : null}
    </div>
  );
}
