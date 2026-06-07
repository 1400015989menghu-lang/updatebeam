"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";

type ImportManifestSourcesButtonProps = {
  missingCount: number;
};

export function ImportManifestSourcesButton({ missingCount }: ImportManifestSourcesButtonProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function runImport() {
    setError(null);
    setMessage(null);

    startTransition(async () => {
      const response = await fetch("/api/internal/manifest-sources/import", {
        method: "POST",
      });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(typeof payload.error === "string" ? payload.error : "Failed to import manifest sources.");
        return;
      }

      const createdCount = typeof payload.createdCount === "number" ? payload.createdCount : 0;
      setMessage(
        createdCount > 0
          ? `Imported ${createdCount} missing manifest sources into the registry.`
          : "No missing manifest sources needed importing.",
      );
      router.refresh();
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button type="button" onClick={runImport} disabled={isPending || missingCount === 0}>
        {isPending ? "Importing…" : missingCount ? `Import ${missingCount} missing sources` : "Manifest already synced"}
      </Button>
      {message ? (
        <p className="text-sm font-medium text-ok">{message}</p>
      ) : null}
      {error ? (
        <p className="text-sm font-medium text-danger">{error}</p>
      ) : null}
    </div>
  );
}
