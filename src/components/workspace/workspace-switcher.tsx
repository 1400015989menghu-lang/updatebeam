"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { WorkspaceMembershipSummary } from "@/lib/workspaces";

type WorkspaceSwitcherProps = {
  memberships: WorkspaceMembershipSummary[];
  currentWorkspaceSlug?: string;
  heading?: string;
  compact?: boolean;
};

function roleLabel(value: string) {
  const normalized = value.toLowerCase();
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

export function WorkspaceSwitcher({
  memberships,
  currentWorkspaceSlug,
  heading = "Workspace switcher",
  compact = false,
}: WorkspaceSwitcherProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function switchWorkspace(workspaceSlug: string) {
    setError(null);

    startTransition(async () => {
      const response = await fetch("/api/workspaces/default", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ workspaceSlug }),
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(
          typeof payload.error === "string"
            ? payload.error
            : "Failed to switch workspace.",
        );
        return;
      }

      router.push(`/app/workspaces/${encodeURIComponent(workspaceSlug)}`);
      router.refresh();
    });
  }

  // ---------- Compact variant (sidebar) ----------
  if (compact) {
    return (
      <div className="space-y-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
          {heading}
        </p>
        <div className="space-y-1">
          {memberships.map((membership) => {
            const isCurrent =
              membership.workspaceSlug === currentWorkspaceSlug;

            return (
              <button
                key={membership.membershipId}
                type="button"
                onClick={() => switchWorkspace(membership.workspaceSlug)}
                disabled={isPending || isCurrent}
                className={cn(
                  "flex w-full items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-left text-[13px] transition",
                  isCurrent
                    ? "border-accent-border bg-accent text-accent-foreground"
                    : "border-border bg-card text-foreground hover:bg-muted disabled:opacity-60",
                )}
                title={
                  isCurrent
                    ? "Current workspace"
                    : `Switch to ${membership.workspaceName}`
                }
              >
                <span className="truncate font-medium">
                  {membership.workspaceName}
                </span>
                {isCurrent ? (
                  <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-accent-foreground">
                    Current
                  </span>
                ) : membership.isDefault ? (
                  <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Default
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
        {error ? (
          <p className="rounded-md border border-danger/40 bg-danger-soft px-2.5 py-1.5 text-xs text-danger">
            {error}
          </p>
        ) : null}
      </div>
    );
  }

  // ---------- Full variant (directory page) ----------
  return (
    <section className="rounded-lg border border-border bg-card p-6 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
            {heading}
          </p>
          <h2 className="mt-1 text-xl font-semibold tracking-tight text-foreground">
            Switch between your workspaces
          </h2>
          <p className="mt-1 max-w-prose text-sm text-muted-foreground">
            Setting a default workspace controls where the next visit to{" "}
            <code className="rounded bg-muted px-1 py-0.5 text-[12px]">
              /app
            </code>{" "}
            lands.
          </p>
        </div>
        <Link
          href="/app/workspaces"
          className="inline-flex h-9 items-center rounded-md border border-input bg-card px-4 text-sm font-medium text-foreground transition hover:bg-muted"
        >
          Open directory
        </Link>
      </div>

      <div className="mt-5 overflow-hidden rounded-lg border border-border">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="bg-muted text-left text-[12px] uppercase tracking-[0.04em] text-muted-foreground">
              <th className="px-4 py-2.5 font-semibold">Workspace</th>
              <th className="px-4 py-2.5 font-semibold">Type</th>
              <th className="px-4 py-2.5 font-semibold">Role</th>
              <th className="px-4 py-2.5 font-semibold">Members</th>
              <th className="px-4 py-2.5 font-semibold">Status</th>
              <th className="px-4 py-2.5" />
            </tr>
          </thead>
          <tbody>
            {memberships.map((membership) => {
              const isCurrent =
                membership.workspaceSlug === currentWorkspaceSlug;

              return (
                <tr
                  key={membership.membershipId}
                  className="border-t border-border hover:bg-muted/60"
                >
                  <td className="px-4 py-3">
                    <div className="font-semibold text-foreground">
                      {membership.workspaceName}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      /{membership.workspaceSlug}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {roleLabel(membership.workspaceType)}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {roleLabel(membership.workspaceRole)}
                  </td>
                  <td className="px-4 py-3 tabular-nums text-muted-foreground">
                    {membership.memberCount}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1.5">
                      {isCurrent ? (
                        <span className="rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-semibold text-accent-foreground">
                          Current
                        </span>
                      ) : null}
                      {membership.isDefault ? (
                        <span className="rounded-full bg-info-soft px-2.5 py-0.5 text-[11px] font-semibold text-info">
                          Default
                        </span>
                      ) : null}
                      {membership.pendingInviteCount > 0 ? (
                        <span className="rounded-full bg-warn-soft px-2.5 py-0.5 text-[11px] font-semibold text-warn">
                          {membership.pendingInviteCount} pending
                        </span>
                      ) : null}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                      <Link
                        href={`/app/workspaces/${encodeURIComponent(membership.workspaceSlug)}`}
                        className="inline-flex h-8 items-center rounded-md border border-input bg-card px-3 text-[13px] font-medium text-foreground transition hover:bg-muted"
                      >
                        Open
                      </Link>
                      <Button
                        type="button"
                        variant={membership.isDefault ? "outline" : "default"}
                        size="sm"
                        onClick={() => switchWorkspace(membership.workspaceSlug)}
                        disabled={isPending || membership.isDefault}
                      >
                        {membership.isDefault ? "Default" : "Make default"}
                      </Button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {error ? (
        <p className="mt-4 rounded-md border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      ) : null}
    </section>
  );
}
