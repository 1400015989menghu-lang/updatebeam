"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { OperatorDirectoryData, WorkspaceMemberRoleOption } from "@/lib/workspace-admin";

type OperatorDirectoryPanelProps = {
  data: OperatorDirectoryData;
};

type BadgeTone = "soft" | "info" | "ok" | "accent";

const BADGE_TONE_CLASS: Record<BadgeTone, string> = {
  soft: "bg-secondary text-muted-foreground",
  info: "bg-info-soft text-info",
  ok: "bg-ok-soft text-ok",
  accent: "bg-accent text-accent-foreground",
};

function Badge({ tone = "soft", children }: { tone?: BadgeTone; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold",
        BADGE_TONE_CLASS[tone],
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {children}
    </span>
  );
}

function roleLabel(role: string) {
  return role === "ADMIN" ? "Admin" : "Member";
}

export function OperatorDirectoryPanel({ data }: OperatorDirectoryPanelProps) {
  const router = useRouter();
  const [membershipFilter, setMembershipFilter] = useState<"all" | "available" | "current">("all");
  const [localQuery, setLocalQuery] = useState("");
  const [isPending, startTransition] = useTransition();
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const normalizedLocalQuery = localQuery.trim().toLowerCase();
  const visibleOperators = data.operators.filter((operator) => {
    const membershipMatch =
      membershipFilter === "all"
        ? true
        : membershipFilter === "available"
          ? !operator.currentWorkspaceMember
          : operator.currentWorkspaceMember;

    if (!membershipMatch) {
      return false;
    }

    if (!normalizedLocalQuery) {
      return true;
    }

    const haystacks = [
      operator.name || "",
      operator.email || "",
      operator.workspaces.map((workspace) => workspace.workspaceName).join(" "),
    ];

    return haystacks.some((value) => value.toLowerCase().includes(normalizedLocalQuery));
  });

  function addToCurrentWorkspace(email: string | null, role: WorkspaceMemberRoleOption) {
    if (!data.currentWorkspace?.canManageMembers || !data.currentWorkspace.workspaceSlug || !email) {
      return;
    }

    setStatus(null);
    setError(null);

    startTransition(async () => {
      const response = await fetch(
        `/api/workspaces/${encodeURIComponent(data.currentWorkspace?.workspaceSlug || "")}/members`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            email,
            role,
          }),
        },
      );
      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(
          typeof payload.error === "string"
            ? payload.error
            : "Failed to add operator to the current workspace.",
        );
        return;
      }

      setStatus(
        `${email} was added to ${data.currentWorkspace?.workspaceName || "the current workspace"} as ${role.toLowerCase()}.`,
      );
      router.refresh();
    });
  }

  const canManage = Boolean(data.currentWorkspace?.canManageMembers);

  return (
    <section className="space-y-4">
      {data.currentWorkspace ? (
        <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Current workspace · {data.currentWorkspace.workspaceName}
              </h2>
              <p className="mt-1 text-[12.5px] leading-6 text-muted-foreground">
                You are browsing operators relative to this workspace. Attach
                someone directly from the table below.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Badge tone="soft">Your role · {roleLabel(data.currentWorkspace.viewerRole)}</Badge>
                <Badge tone={canManage ? "ok" : "soft"}>
                  {canManage ? "Can manage members" : "View only"}
                </Badge>
              </div>
            </div>

            <Link
              href={`/app/workspaces/${encodeURIComponent(data.currentWorkspace.workspaceSlug)}/members`}
              className="inline-flex h-9 items-center rounded-md border border-input bg-card px-3 text-[13px] font-medium text-foreground transition hover:bg-muted"
            >
              Open members
            </Link>
          </div>
        </section>
      ) : null}

      {/* Refine filter bar */}
      <section className="rounded-lg border border-border bg-card p-4 shadow-sm">
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_220px] lg:items-end">
          <label className="space-y-1.5">
            <span className="block text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">
              Refine visible operators
            </span>
            <input
              value={localQuery}
              onChange={(event) => setLocalQuery(event.target.value)}
              placeholder="Filter by name, email, or workspace"
              className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20"
            />
          </label>

          <label className="space-y-1.5">
            <span className="block text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">
              Workspace relationship
            </span>
            <select
              value={membershipFilter}
              onChange={(event) =>
                setMembershipFilter(event.target.value as "all" | "available" | "current")
              }
              className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20"
            >
              <option value="all">All operators</option>
              <option value="available">Not yet in current workspace</option>
              <option value="current">Already in current workspace</option>
            </select>
          </label>
        </div>
      </section>

      {error ? (
        <p className="rounded-md border border-danger/40 bg-danger-soft px-4 py-3 text-sm text-danger">
          {error}
        </p>
      ) : null}
      {status ? (
        <p className="rounded-md border border-ok/40 bg-ok-soft px-4 py-3 text-sm text-ok">
          {status}
        </p>
      ) : null}

      {/* Operators table */}
      <section className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-muted text-left text-[12px] uppercase tracking-[0.04em] text-muted-foreground">
                <th className="px-4 py-2.5 font-semibold">Operator</th>
                <th className="px-4 py-2.5 font-semibold">App role</th>
                <th className="px-4 py-2.5 text-right font-semibold">Workspaces</th>
                <th className="px-4 py-2.5 font-semibold">Joined</th>
                <th className="px-4 py-2.5 text-right font-semibold" />
              </tr>
            </thead>
            <tbody>
              {visibleOperators.map((operator) => (
                <tr key={operator.userId} className="border-t border-border align-top hover:bg-muted/50">
                  <td className="px-4 py-3">
                    <div className="font-medium text-foreground">
                      {operator.name || operator.email || "Signed-in operator"}
                    </div>
                    <div className="mt-0.5 text-[12.5px] text-muted-foreground">
                      {operator.email || "No email available"}
                    </div>
                    {operator.currentWorkspaceMember ? (
                      <div className="mt-1.5">
                        <Badge tone="ok">In current workspace</Badge>
                      </div>
                    ) : null}
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={operator.userRole === "ADMIN" ? "accent" : "soft"}>
                      {roleLabel(operator.userRole)}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-right text-base font-semibold tabular-nums text-foreground">
                    {operator.workspaceCount}
                  </td>
                  <td className="px-4 py-3 tabular-nums text-muted-foreground">
                    {operator.joinedAt.slice(0, 10)}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <Link
                        href={`/app/operators/${encodeURIComponent(operator.userId)}${data.currentWorkspace ? `?workspaceSlug=${encodeURIComponent(data.currentWorkspace.workspaceSlug)}` : ""}`}
                        className="text-[13px] font-medium text-primary hover:underline"
                      >
                        View
                      </Link>
                      {canManage ? (
                        <>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isPending || !operator.canAddToCurrentWorkspace || !operator.email}
                            onClick={() => addToCurrentWorkspace(operator.email, "MEMBER")}
                          >
                            Add as member
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            disabled={isPending || !operator.canAddToCurrentWorkspace || !operator.email}
                            onClick={() => addToCurrentWorkspace(operator.email, "ADMIN")}
                          >
                            Add as admin
                          </Button>
                        </>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}

              {visibleOperators.length === 0 ? (
                <tr className="border-t border-border">
                  <td colSpan={5} className="px-4 py-10 text-center text-sm text-muted-foreground">
                    No operators match this view. Adjust the search or workspace
                    relationship filter to broaden the directory again.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </section>
  );
}
