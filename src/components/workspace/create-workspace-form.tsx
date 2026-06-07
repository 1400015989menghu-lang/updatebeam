"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";

export function CreateWorkspaceForm() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [name, setName] = useState("");
  const [makeDefault, setMakeDefault] = useState(true);
  const [error, setError] = useState<string | null>(null);

  function createWorkspace() {
    setError(null);

    startTransition(async () => {
      const response = await fetch("/api/workspaces", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name,
          makeDefault,
        }),
      });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(typeof payload.error === "string" ? payload.error : "Failed to create workspace.");
        return;
      }

      const nextWorkspaceSlug =
        typeof payload.workspace?.workspaceSlug === "string" ? payload.workspace.workspaceSlug : null;

      setName("");
      if (nextWorkspaceSlug) {
        router.push(`/app/workspaces/${encodeURIComponent(nextWorkspaceSlug)}`);
      }
      router.refresh();
    });
  }

  return (
    <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
      <h2 className="text-sm font-semibold text-foreground">Create workspace</h2>
      <p className="mt-1 text-[12.5px] leading-6 text-muted-foreground">
        Your personal workspace is provisioned automatically. Create a separate
        team workspace for a new operating lane, client, or experiment.
      </p>

      <div className="mt-4 space-y-4">
        <label className="space-y-1.5">
          <span className="block text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">
            Workspace name
          </span>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Klang Valley Finance Ops"
            disabled={isPending}
            className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20 disabled:bg-muted disabled:text-muted-foreground"
          />
        </label>

        <label className="flex items-start gap-3 rounded-md border border-border bg-muted/40 px-4 py-3 text-sm text-foreground">
          <input
            type="checkbox"
            checked={makeDefault}
            onChange={(event) => setMakeDefault(event.target.checked)}
            disabled={isPending}
            className="mt-0.5 size-4 rounded border-input text-primary focus:ring-ring/30"
          />
          <span className="text-[13px] leading-6 text-muted-foreground">
            Make this my default workspace, so the next sign-in lands here.
          </span>
        </label>

        <Button
          type="button"
          className="w-full"
          onClick={createWorkspace}
          disabled={isPending || name.trim().length < 2}
        >
          {isPending ? "Creating…" : "Create workspace"}
        </Button>
      </div>

      {error ? (
        <p className="mt-4 rounded-md border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      ) : null}
    </section>
  );
}
