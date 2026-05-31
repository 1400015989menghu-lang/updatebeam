"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import type { WorkspaceMemberRoleOption } from "@/lib/workspace-admin";

type OperatorCurrentWorkspaceActionsProps = {
  operatorEmail: string | null;
  operatorLabel: string;
  currentWorkspace: {
    workspaceSlug: string;
    workspaceName: string;
    viewerRole: "OWNER" | "ADMIN" | "MEMBER";
    canManageMembers: boolean;
    currentWorkspaceMember: boolean;
    currentWorkspaceMembershipId: string | null;
    currentWorkspaceMembershipRole: "OWNER" | "ADMIN" | "MEMBER" | null;
    canAddToCurrentWorkspace: boolean;
    canChangeCurrentWorkspaceRole: boolean;
    canRemoveFromCurrentWorkspace: boolean;
  };
};

const fieldClass =
  "h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20 disabled:bg-muted disabled:text-muted-foreground";
const labelClass =
  "block text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground";

export function OperatorCurrentWorkspaceActions({
  operatorEmail,
  operatorLabel,
  currentWorkspace,
}: OperatorCurrentWorkspaceActionsProps) {
  const router = useRouter();
  const [role, setRole] = useState<WorkspaceMemberRoleOption>(
    currentWorkspace.currentWorkspaceMembershipRole === "ADMIN" ? "ADMIN" : "MEMBER",
  );
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function handleMutation(
    input: {
      method: "POST" | "PATCH" | "DELETE";
      role?: WorkspaceMemberRoleOption;
      successMessage: string;
    },
  ) {
    setError(null);
    setSuccess(null);

    const targetPath =
      input.method === "POST"
        ? `/api/workspaces/${encodeURIComponent(currentWorkspace.workspaceSlug)}/members`
        : `/api/workspaces/${encodeURIComponent(currentWorkspace.workspaceSlug)}/members/${encodeURIComponent(currentWorkspace.currentWorkspaceMembershipId || "")}`;

    startTransition(async () => {
      const response = await fetch(targetPath, {
        method: input.method,
        headers:
          input.method === "DELETE"
            ? undefined
            : {
                "Content-Type": "application/json",
              },
        body:
          input.method === "DELETE"
            ? undefined
            : JSON.stringify(
                input.method === "POST"
                  ? {
                      email: operatorEmail,
                      role: input.role,
                    }
                  : {
                      role: input.role,
                    },
              ),
      });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(
          typeof payload.error === "string"
            ? payload.error
            : "Failed to update the current workspace membership.",
        );
        return;
      }

      setSuccess(input.successMessage);
      router.refresh();
    });
  }

  function addToCurrentWorkspace() {
    if (!operatorEmail) {
      setError("This operator does not have an email available for membership actions.");
      return;
    }

    void handleMutation({
      method: "POST",
      role,
      successMessage: `${operatorLabel} was added to ${currentWorkspace.workspaceName} as ${role.toLowerCase()}.`,
    });
  }

  function saveCurrentWorkspaceRole() {
    if (!currentWorkspace.currentWorkspaceMembershipId) {
      setError("This membership could not be resolved for the current workspace.");
      return;
    }

    void handleMutation({
      method: "PATCH",
      role,
      successMessage: `${operatorLabel}'s current workspace role is now ${role.toLowerCase()}.`,
    });
  }

  function removeFromCurrentWorkspace() {
    if (!currentWorkspace.currentWorkspaceMembershipId) {
      setError("This membership could not be resolved for removal.");
      return;
    }

    if (
      !window.confirm(`Remove ${operatorLabel} from ${currentWorkspace.workspaceName}?`)
    ) {
      return;
    }

    void handleMutation({
      method: "DELETE",
      successMessage: `${operatorLabel} was removed from ${currentWorkspace.workspaceName}.`,
    });
  }

  return (
    <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
      <h2 className="text-sm font-semibold text-foreground">
        Workspace actions
      </h2>
      <p className="mt-1 text-[12.5px] leading-6 text-muted-foreground">
        Manage this operator&apos;s access to{" "}
        <span className="font-medium text-foreground">{currentWorkspace.workspaceName}</span>.
      </p>

      <div className="mt-3 flex flex-wrap gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-2.5 py-0.5 text-[12px] font-semibold text-muted-foreground">
          <span className="h-1.5 w-1.5 rounded-full bg-current" />
          Your role · {currentWorkspace.viewerRole === "OWNER" ? "Owner" : currentWorkspace.viewerRole === "ADMIN" ? "Admin" : "Member"}
        </span>
        {currentWorkspace.currentWorkspaceMember ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-ok-soft px-2.5 py-0.5 text-[12px] font-semibold text-ok">
            <span className="h-1.5 w-1.5 rounded-full bg-current" />
            In this workspace
            {currentWorkspace.currentWorkspaceMembershipRole
              ? ` · ${currentWorkspace.currentWorkspaceMembershipRole === "OWNER" ? "Owner" : currentWorkspace.currentWorkspaceMembershipRole === "ADMIN" ? "Admin" : "Member"}`
              : ""}
          </span>
        ) : null}
      </div>

      {currentWorkspace.currentWorkspaceMember ? (
        currentWorkspace.canChangeCurrentWorkspaceRole || currentWorkspace.canRemoveFromCurrentWorkspace ? (
          <div className="mt-4 space-y-3">
            <label className="space-y-1.5">
              <span className={labelClass}>Workspace role</span>
              <select
                value={role}
                onChange={(event) => setRole(event.target.value as WorkspaceMemberRoleOption)}
                disabled={isPending || !currentWorkspace.canChangeCurrentWorkspaceRole}
                className={fieldClass}
              >
                <option value="MEMBER">Member</option>
                <option value="ADMIN">Admin</option>
              </select>
            </label>

            <Button
              type="button"
              variant="outline"
              className="w-full"
              disabled={
                isPending ||
                !currentWorkspace.canChangeCurrentWorkspaceRole ||
                role === currentWorkspace.currentWorkspaceMembershipRole
              }
              onClick={saveCurrentWorkspaceRole}
            >
              {isPending ? "Saving…" : "Save role"}
            </Button>

            <Button
              type="button"
              variant="destructive"
              className="w-full"
              disabled={isPending || !currentWorkspace.canRemoveFromCurrentWorkspace}
              onClick={removeFromCurrentWorkspace}
            >
              Remove from workspace
            </Button>
          </div>
        ) : (
          <p className="mt-4 rounded-md border border-ok/40 bg-ok-soft px-4 py-3 text-sm text-ok">
            {operatorLabel} already has access to this workspace. Owner
            memberships and your own membership cannot be changed here.
          </p>
        )
      ) : currentWorkspace.canManageMembers ? (
        <div className="mt-4 space-y-3">
          <label className="space-y-1.5">
            <span className={labelClass}>Add to workspace as</span>
            <select
              value={role}
              onChange={(event) => setRole(event.target.value as WorkspaceMemberRoleOption)}
              disabled={isPending}
              className={fieldClass}
            >
              <option value="MEMBER">Member</option>
              <option value="ADMIN">Admin</option>
            </select>
          </label>

          <Button
            type="button"
            className="w-full"
            disabled={isPending || !currentWorkspace.canAddToCurrentWorkspace || !operatorEmail}
            onClick={addToCurrentWorkspace}
          >
            {isPending ? "Adding…" : "Add to workspace"}
          </Button>
        </div>
      ) : (
        <p className="mt-4 rounded-md border border-warn/40 bg-warn-soft px-4 py-3 text-sm text-warn">
          You can inspect this operator, but only workspace owners can attach
          them to the current workspace.
        </p>
      )}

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
