"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { WorkspaceInviteSummary, WorkspaceMemberRoleOption } from "@/lib/workspace-admin";

type WorkspaceInviteManagerProps = {
  workspaceSlug: string;
  workspaceName: string;
  canManageMembers: boolean;
  invites: WorkspaceInviteSummary[];
};

type InviteTone = "ok" | "soft" | "warn" | "info";

const INVITE_META: Record<
  WorkspaceInviteSummary["status"],
  { label: string; tone: InviteTone }
> = {
  PENDING: { label: "Pending", tone: "warn" },
  ACCEPTED: { label: "Accepted", tone: "ok" },
  REVOKED: { label: "Revoked", tone: "soft" },
  EXPIRED: { label: "Expired", tone: "soft" },
};

const TONE_CLASS: Record<InviteTone, string> = {
  ok: "bg-ok-soft text-ok",
  soft: "bg-secondary text-muted-foreground",
  warn: "bg-warn-soft text-warn",
  info: "bg-info-soft text-info",
};

function inviteMeta(status: WorkspaceInviteSummary["status"]) {
  return INVITE_META[status] || { label: "Pending", tone: "warn" as InviteTone };
}

function inviteRoleLabel(role: WorkspaceInviteSummary["role"]) {
  switch (role) {
    case "OWNER":
      return "Owner";
    case "ADMIN":
      return "Admin";
    default:
      return "Member";
  }
}

export function WorkspaceInviteManager({
  workspaceSlug,
  workspaceName,
  canManageMembers,
  invites,
}: WorkspaceInviteManagerProps) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<WorkspaceMemberRoleOption>("MEMBER");
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  function createInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);

    startTransition(async () => {
      const response = await fetch(
        `/api/workspaces/${encodeURIComponent(workspaceSlug)}/invites`,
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
        setError(typeof payload.error === "string" ? payload.error : "Failed to create workspace invite.");
        return;
      }

      setEmail("");
      setRole("MEMBER");
      setSuccess("Workspace invite created.");
      router.refresh();
    });
  }

  function revokeInvite(inviteId: string) {
    setError(null);
    setSuccess(null);

    startTransition(async () => {
      const response = await fetch(
        `/api/workspaces/${encodeURIComponent(workspaceSlug)}/invites/${encodeURIComponent(inviteId)}`,
        {
          method: "DELETE",
        },
      );
      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(typeof payload.error === "string" ? payload.error : "Failed to revoke workspace invite.");
        return;
      }

      setSuccess("Workspace invite revoked.");
      router.refresh();
    });
  }

  function refreshInvite(inviteId: string, emailAddress: string) {
    setError(null);
    setSuccess(null);

    startTransition(async () => {
      const response = await fetch(
        `/api/workspaces/${encodeURIComponent(workspaceSlug)}/invites/${encodeURIComponent(inviteId)}/refresh`,
        {
          method: "POST",
        },
      );
      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(typeof payload.error === "string" ? payload.error : "Failed to refresh workspace invite.");
        return;
      }

      setSuccess(`Invite link refreshed for ${emailAddress}.`);
      router.refresh();
    });
  }

  async function copyInviteLink(invite: WorkspaceInviteSummary) {
    const inviteUrl = `${window.location.origin}${invite.acceptPath}`;

    try {
      await navigator.clipboard.writeText(inviteUrl);
      setSuccess(`Invite link copied for ${invite.email}.`);
      setError(null);
    } catch {
      setError("Clipboard access failed. Try again, or refresh the invite link.");
    }
  }

  const fieldClass =
    "h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20 disabled:bg-muted disabled:text-muted-foreground";
  const labelClass =
    "block text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground";

  return (
    <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-foreground">
            Invitations
          </h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
            Invite an operator into {workspaceName}. The invited email can sign in
            with a shareable join link. Invitations expire after their validity
            window.
          </p>
        </div>
        <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[12px] font-semibold tabular-nums text-muted-foreground">
          {invites.length} record{invites.length === 1 ? "" : "s"}
        </span>
      </div>

      {canManageMembers ? (
        <form
          className="mt-4 grid gap-3 rounded-md border border-border bg-muted/40 p-4 lg:grid-cols-[minmax(0,1fr)_180px_auto] lg:items-end"
          onSubmit={createInvite}
        >
          <label className="space-y-1.5">
            <span className={labelClass}>Invite email</span>
            <Input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="new-operator@example.com"
              disabled={isPending}
            />
          </label>

          <label className="space-y-1.5">
            <span className={labelClass}>Workspace role</span>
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

          <Button type="submit" disabled={isPending || email.trim().length < 3}>
            {isPending ? "Creating..." : "Create invite"}
          </Button>
        </form>
      ) : (
        <p className="mt-4 rounded-md border border-warn/40 bg-warn-soft px-4 py-3 text-sm text-warn">
          You can review invite status, but only workspace owners can issue or
          revoke invites.
        </p>
      )}

      {error ? (
        <p className="mt-3 rounded-md border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      ) : null}
      {success ? (
        <p className="mt-3 rounded-md border border-ok/40 bg-ok-soft px-3 py-2 text-sm text-ok">
          {success}
        </p>
      ) : null}

      <div className="mt-4 overflow-hidden rounded-md border border-border">
        {invites.length > 0 ? (
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-muted text-left text-[12px] uppercase tracking-[0.04em] text-muted-foreground">
                <th className="px-4 py-2.5 font-semibold">Email</th>
                <th className="px-3 py-2.5 font-semibold">Role</th>
                <th className="px-3 py-2.5 font-semibold">Status</th>
                <th className="px-3 py-2.5 font-semibold">Expires</th>
                <th className="px-4 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {invites.map((invite) => {
                const meta = inviteMeta(invite.status);
                return (
                  <tr
                    key={invite.inviteId}
                    className="border-t border-border hover:bg-muted/50"
                  >
                    <td className="px-4 py-3">
                      <div className="font-medium text-foreground">
                        {invite.email}
                      </div>
                      <div className="mt-0.5 text-[12px] tabular-nums text-muted-foreground">
                        Created {invite.createdAt.slice(0, 10)}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-muted-foreground">
                      {inviteRoleLabel(invite.role)}
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${TONE_CLASS[meta.tone]}`}
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-current" />
                        {meta.label}
                      </span>
                    </td>
                    <td className="px-3 py-3 tabular-nums text-muted-foreground">
                      {invite.expiresAt.slice(0, 10)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap justify-end gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => copyInviteLink(invite)}
                        >
                          Copy link
                        </Button>
                        {invite.canRefresh ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isPending}
                            onClick={() => refreshInvite(invite.inviteId, invite.email)}
                          >
                            Refresh
                          </Button>
                        ) : null}
                        {invite.canRevoke ? (
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            disabled={isPending}
                            onClick={() => revokeInvite(invite.inviteId)}
                          >
                            Revoke
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <div className="px-4 py-10 text-center text-sm text-muted-foreground">
            No invites yet. Create a join link when an operator has not signed in
            before, or when you want a cleaner handoff than manual instructions.
          </div>
        )}
      </div>
    </section>
  );
}
