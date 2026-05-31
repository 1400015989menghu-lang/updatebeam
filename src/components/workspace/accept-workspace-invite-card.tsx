"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { WorkspaceInvitePreview } from "@/lib/workspace-admin";

type AcceptWorkspaceInviteCardProps = {
  invite: WorkspaceInvitePreview;
  currentUserEmail?: string | null;
};

type BadgeTone = "soft" | "info" | "ok" | "danger" | "accent";

const BADGE_TONE_CLASS: Record<BadgeTone, string> = {
  soft: "bg-secondary text-muted-foreground",
  info: "bg-info-soft text-info",
  ok: "bg-ok-soft text-ok",
  danger: "bg-danger-soft text-danger",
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
  switch (role) {
    case "OWNER":
      return "Owner";
    case "ADMIN":
      return "Admin";
    default:
      return "Member";
  }
}

function inviteStatusMeta(status: string): { label: string; tone: BadgeTone } {
  switch (status) {
    case "PENDING":
      return { label: "Pending", tone: "info" };
    case "ACCEPTED":
      return { label: "Accepted", tone: "ok" };
    case "REVOKED":
      return { label: "Revoked", tone: "danger" };
    case "EXPIRED":
      return { label: "Expired", tone: "soft" };
    default:
      return { label: status, tone: "soft" };
  }
}

export function AcceptWorkspaceInviteCard({
  invite,
  currentUserEmail,
}: AcceptWorkspaceInviteCardProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [isDefaultPending, startDefaultTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [acceptedWorkspaceSlug, setAcceptedWorkspaceSlug] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const normalizedCurrentEmail = (currentUserEmail || "").trim().toLowerCase();
  const emailMatches = normalizedCurrentEmail === invite.email;
  const canAccept = invite.status === "PENDING" && emailMatches;
  const statusMeta = inviteStatusMeta(invite.status);

  function acceptInvite() {
    setError(null);
    setSuccess(null);

    startTransition(async () => {
      const response = await fetch(
        `/api/workspace-invites/${encodeURIComponent(invite.token)}/accept`,
        {
          method: "POST",
        },
      );
      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(
          typeof payload.error === "string"
            ? payload.error
            : "Failed to accept workspace invite.",
        );
        return;
      }

      const workspaceSlug =
        typeof payload.result?.membership?.workspaceSlug === "string"
          ? payload.result.membership.workspaceSlug
          : invite.workspace.slug;

      setAcceptedWorkspaceSlug(workspaceSlug);
      setSuccess(
        payload.result?.alreadyHadAccess
          ? "You already had access to this workspace. The invite is now marked as accepted."
          : `You have joined ${invite.workspace.name}.`,
      );
      router.refresh();
    });
  }

  function makeAcceptedWorkspaceDefault() {
    if (!acceptedWorkspaceSlug) {
      return;
    }

    setError(null);

    startDefaultTransition(async () => {
      const response = await fetch("/api/workspaces/default", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          workspaceSlug: acceptedWorkspaceSlug,
        }),
      });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(
          typeof payload.error === "string"
            ? payload.error
            : "Failed to update your default workspace.",
        );
        return;
      }

      setSuccess(
        `You have joined ${invite.workspace.name}. This workspace is now your default landing space.`,
      );
      router.push("/app");
      router.refresh();
    });
  }

  return (
    <section className="rounded-lg border border-border bg-card p-6 shadow-sm">
      <p className="text-[12px] font-semibold uppercase tracking-[0.04em] text-muted-foreground">
        Workspace invitation
      </p>
      <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-foreground">
        You&apos;re invited to join a workspace
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Review the invitation details below, then accept to get access.
      </p>

      <dl className="mt-6 grid grid-cols-1 gap-x-7 gap-y-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <dt className="text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">
            Workspace name
          </dt>
          <dd className="mt-1 text-sm font-semibold text-foreground">
            {invite.workspace.name}
          </dd>
        </div>
        <div>
          <dt className="text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">
            Role you&apos;ll receive
          </dt>
          <dd className="mt-1.5">
            <Badge tone="soft">{roleLabel(invite.role)}</Badge>
          </dd>
        </div>
        <div>
          <dt className="text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">
            Invitation status
          </dt>
          <dd className="mt-1.5">
            <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
          </dd>
        </div>
        <div>
          <dt className="text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">
            Invitation expires
          </dt>
          <dd className="mt-1 text-sm tabular-nums text-foreground">
            {invite.expiresAt.slice(0, 10)}
          </dd>
        </div>
        <div>
          <dt className="text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">
            Invited email
          </dt>
          <dd className="mt-1 truncate text-sm text-foreground">{invite.email}</dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">
            Invited by
          </dt>
          <dd className="mt-1 text-sm text-foreground">
            {invite.invitedBy.name || invite.invitedBy.email || "An internal owner"}
          </dd>
        </div>
      </dl>

      {!currentUserEmail ? (
        <div className="mt-6 space-y-3 rounded-md border border-info/40 bg-info-soft px-4 py-3 text-sm text-info">
          <p>
            Sign in first with {invite.email}, then come back to accept this
            invitation.
          </p>
          <Link
            href={`/login?callbackUrl=${encodeURIComponent(`/join/${invite.token}`)}`}
            className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-[13px] font-medium text-primary-foreground transition hover:bg-primary/90"
          >
            Sign in to accept
          </Link>
        </div>
      ) : !emailMatches ? (
        <div className="mt-6 rounded-md border border-warn/40 bg-warn-soft px-4 py-3 text-sm text-warn">
          You are signed in as {currentUserEmail}, but this invitation is for{" "}
          {invite.email}. Sign out and use the invited email instead.
        </div>
      ) : invite.status !== "PENDING" ? (
        <div className="mt-6 rounded-md border border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
          This invitation can no longer be accepted because it is{" "}
          {statusMeta.label.toLowerCase()}. Ask the workspace owner for a fresh
          invitation link if you still need access.
        </div>
      ) : (
        <div className="mt-6 flex flex-wrap gap-2">
          <Button type="button" disabled={isPending || !canAccept} onClick={acceptInvite}>
            {isPending ? "Accepting…" : "Accept & join"}
          </Button>
          <Link
            href="/login"
            className="inline-flex h-9 items-center rounded-md border border-input bg-card px-4 text-[13px] font-medium text-foreground transition hover:bg-muted"
          >
            Decline
          </Link>
        </div>
      )}

      {error ? (
        <p className="mt-4 rounded-md border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      ) : null}
      {success ? (
        <div className="mt-4 space-y-3 rounded-md border border-ok/40 bg-ok-soft px-4 py-3 text-sm text-ok">
          <p>{success}</p>
          {acceptedWorkspaceSlug ? (
            <div className="flex flex-wrap gap-2">
              <Link
                href={`/app/workspaces/${encodeURIComponent(acceptedWorkspaceSlug)}`}
                className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-[13px] font-medium text-primary-foreground transition hover:bg-primary/90"
              >
                Open workspace
              </Link>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isDefaultPending}
                onClick={makeAcceptedWorkspaceDefault}
              >
                {isDefaultPending ? "Saving default…" : "Make this my default workspace"}
              </Button>
              <Link
                href="/app/workspaces"
                className="inline-flex h-9 items-center rounded-md border border-input bg-card px-4 text-[13px] font-medium text-foreground transition hover:bg-muted"
              >
                All workspaces
              </Link>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
