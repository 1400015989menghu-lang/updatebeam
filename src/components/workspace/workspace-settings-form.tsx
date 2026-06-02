"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";

type WorkspaceSettingsFormProps = {
  workspaceSlug: string;
  initialName: string;
  canManage: boolean;
};

export function WorkspaceSettingsForm({
  workspaceSlug,
  initialName,
  canManage,
}: WorkspaceSettingsFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [name, setName] = useState(initialName);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  function saveSettings() {
    setError(null);
    setSuccess(null);

    startTransition(async () => {
      const response = await fetch(`/api/workspaces/${encodeURIComponent(workspaceSlug)}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ name }),
      });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(typeof payload.error === "string" ? payload.error : "Failed to update workspace settings.");
        return;
      }

      setSuccess("Workspace settings saved.");
      router.refresh();
    });
  }

  return (
    <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
      <div>
        <h2 className="text-sm font-semibold text-foreground">
          Identity and naming
        </h2>
        <p className="mt-1 max-w-3xl text-[12.5px] leading-6 text-muted-foreground">
          Keep the workspace name current so internal operators know where
          source requests, feedback, and reviews belong.
        </p>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
        <label className="space-y-1.5">
          <span className="block text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">
            Workspace name
          </span>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            disabled={!canManage || isPending}
            className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20 disabled:bg-muted disabled:text-muted-foreground"
          />
        </label>

        <Button
          type="button"
          onClick={saveSettings}
          disabled={!canManage || isPending || !name.trim() || name.trim() === initialName}
        >
          {isPending ? "Saving..." : "Save settings"}
        </Button>
      </div>

      {!canManage ? (
        <p className="mt-4 rounded-md border border-warn/40 bg-warn-soft px-3 py-2 text-sm text-warn">
          Only workspace owners or admins can change workspace settings.
        </p>
      ) : null}

      {error ? (
        <p className="mt-4 rounded-md border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      ) : null}

      {success ? (
        <p className="mt-4 rounded-md border border-ok/40 bg-ok-soft px-3 py-2 text-sm text-ok">
          {success}
        </p>
      ) : null}
    </section>
  );
}
