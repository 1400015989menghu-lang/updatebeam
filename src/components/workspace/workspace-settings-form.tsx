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
    <section className="rounded-[1.75rem] border border-slate-200 bg-white/90 p-6 shadow-sm shadow-slate-200/50">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
          Workspace settings
        </p>
        <h2 className="mt-2 text-2xl font-semibold text-slate-950">Identity and naming</h2>
        <p className="mt-2 max-w-3xl text-sm leading-7 text-slate-600">
          Keep the workspace name current so internal operators know where source requests, feedback, and reviews belong.
        </p>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
        <label className="space-y-2 text-sm font-medium text-slate-800">
          Workspace name
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            disabled={!canManage || isPending}
            className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-emerald-300 disabled:bg-slate-100 disabled:text-slate-500"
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
        <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Only workspace owners or admins can change workspace settings.
        </p>
      ) : null}

      {error ? (
        <p className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>
      ) : null}

      {success ? (
        <p className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          {success}
        </p>
      ) : null}
    </section>
  );
}

