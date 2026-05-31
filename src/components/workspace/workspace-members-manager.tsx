"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type {
  WorkspaceMembersData,
  WorkspaceMemberSummary,
  WorkspaceMemberRoleOption,
} from "@/lib/workspace-admin";

type WorkspaceMembersManagerProps = {
  workspaceSlug: string;
  data: WorkspaceMembersData;
};

type AddMemberOptions = {
  email: string;
  role: WorkspaceMemberRoleOption;
  successMessage?: string;
};

type RoleTone = "accent" | "info" | "soft";

const ROLE_TONE_CLASS: Record<RoleTone, string> = {
  accent: "bg-accent text-accent-foreground",
  info: "bg-info-soft text-info",
  soft: "bg-secondary text-muted-foreground",
};

function membershipMeta(role: string): { label: string; tone: RoleTone } {
  switch (role) {
    case "OWNER":
      return { label: "Owner", tone: "accent" };
    case "ADMIN":
      return { label: "Admin", tone: "info" };
    default:
      return { label: "Member", tone: "soft" };
  }
}

function roleLabel(role: WorkspaceMemberRoleOption) {
  return role === "ADMIN" ? "Admin" : "Member";
}

const fieldClass =
  "h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20 disabled:bg-muted disabled:text-muted-foreground";
const labelClass =
  "block text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground";

function MemberRow({
  workspaceSlug,
  member,
  canManageMembers,
}: {
  workspaceSlug: string;
  member: WorkspaceMemberSummary;
  canManageMembers: boolean;
}) {
  const router = useRouter();
  const [selectedRole, setSelectedRole] = useState<WorkspaceMemberRoleOption>(
    member.role === "ADMIN" ? "ADMIN" : "MEMBER",
  );
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const meta = membershipMeta(member.role);
  const showControls = canManageMembers && member.canChangeRole;

  function updateRole() {
    setError(null);
    setSuccess(null);

    startTransition(async () => {
      const response = await fetch(
        `/api/workspaces/${encodeURIComponent(workspaceSlug)}/members/${encodeURIComponent(member.membershipId)}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            role: selectedRole,
          }),
        },
      );
      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(typeof payload.error === "string" ? payload.error : "Failed to update member role.");
        return;
      }

      setSuccess("Workspace role updated.");
      router.refresh();
    });
  }

  function removeMember() {
    if (
      !window.confirm(
        `Remove ${member.name || member.email || "this member"} from the workspace?`,
      )
    ) {
      return;
    }

    setError(null);
    setSuccess(null);

    startTransition(async () => {
      const response = await fetch(
        `/api/workspaces/${encodeURIComponent(workspaceSlug)}/members/${encodeURIComponent(member.membershipId)}`,
        {
          method: "DELETE",
        },
      );
      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(typeof payload.error === "string" ? payload.error : "Failed to remove member.");
        return;
      }

      setSuccess("Workspace member removed.");
      router.refresh();
    });
  }

  return (
    <>
      <tr className="border-t border-border hover:bg-muted/50">
        <td className="px-4 py-3">
          <div className="font-medium text-foreground">
            {member.name || member.email || "Workspace member"}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[12px] text-muted-foreground">
            {member.email || "No email on file"}
            {member.isCurrentUser ? (
              <span className="rounded-full bg-info-soft px-2 py-0.5 text-[11px] font-semibold text-info">
                You
              </span>
            ) : null}
          </div>
        </td>
        <td className="px-3 py-3">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${ROLE_TONE_CLASS[meta.tone]}`}
          >
            {meta.label}
          </span>
        </td>
        <td className="px-3 py-3 tabular-nums text-muted-foreground">
          {member.createdAt.slice(0, 10)}
        </td>
        <td className="px-3 py-3">
          {member.isDefault ? (
            <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[12px] font-medium text-muted-foreground">
              Default
            </span>
          ) : (
            <span className="text-muted-foreground">—</span>
          )}
        </td>
        <td className="px-4 py-3">
          {showControls ? (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <select
                value={selectedRole}
                onChange={(event) => setSelectedRole(event.target.value as WorkspaceMemberRoleOption)}
                disabled={isPending}
                className="h-8 rounded-md border border-input bg-card px-2 text-[13px] text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20 disabled:bg-muted"
              >
                <option value="ADMIN">{roleLabel("ADMIN")}</option>
                <option value="MEMBER">{roleLabel("MEMBER")}</option>
              </select>
              <Button
                type="button"
                size="sm"
                onClick={updateRole}
                disabled={isPending || selectedRole === member.role}
              >
                {isPending ? "Saving..." : "Save"}
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={removeMember}
                disabled={isPending || !member.canRemove}
              >
                Remove
              </Button>
            </div>
          ) : (
            <div className="text-right text-[12px] text-muted-foreground">
              {member.role === "OWNER" ? "Owner role is fixed" : "No actions"}
            </div>
          )}
        </td>
      </tr>
      {error || success ? (
        <tr className="border-t border-border">
          <td colSpan={5} className="px-4 pb-3">
            {error ? (
              <p className="rounded-md border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-danger">
                {error}
              </p>
            ) : null}
            {success ? (
              <p className="rounded-md border border-ok/40 bg-ok-soft px-3 py-2 text-sm text-ok">
                {success}
              </p>
            ) : null}
          </td>
        </tr>
      ) : null}
    </>
  );
}

export function WorkspaceMembersManager({
  workspaceSlug,
  data,
}: WorkspaceMembersManagerProps) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<WorkspaceMemberRoleOption>("MEMBER");
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [directoryQuery, setDirectoryQuery] = useState("");
  const [directoryFilter, setDirectoryFilter] = useState<"all" | "available" | "current">("all");
  const [onboardingEmail, setOnboardingEmail] = useState("");
  const [onboardingRole, setOnboardingRole] = useState<WorkspaceMemberRoleOption>("MEMBER");
  const [onboardingStatus, setOnboardingStatus] = useState<string | null>(null);

  const normalizedDirectoryQuery = directoryQuery.trim().toLowerCase();
  const filteredOperators = data.knownOperators.filter((operator) => {
    const matchesMembership =
      directoryFilter === "all"
        ? true
        : directoryFilter === "available"
          ? !operator.currentWorkspaceMember
          : operator.currentWorkspaceMember;

    if (!matchesMembership) {
      return false;
    }

    if (!normalizedDirectoryQuery) {
      return true;
    }

    const haystacks = [
      operator.name || "",
      operator.email || "",
      operator.workspaces.map((workspace) => workspace.workspaceName).join(" "),
      operator.workspaces.map((workspace) => workspace.workspaceSlug).join(" "),
    ];

    return haystacks.some((value) => value.toLowerCase().includes(normalizedDirectoryQuery));
  });

  function submitAddMember(input: AddMemberOptions) {
    setError(null);
    setSuccess(null);

    startTransition(async () => {
      const response = await fetch(
        `/api/workspaces/${encodeURIComponent(workspaceSlug)}/members`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            email: input.email,
            role: input.role,
          }),
        },
      );
      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(typeof payload.error === "string" ? payload.error : "Failed to add workspace member.");
        return;
      }

      setEmail("");
      setRole("MEMBER");
      setSuccess(input.successMessage || "Workspace member added.");
      router.refresh();
    });
  }

  function addMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    submitAddMember({
      email,
      role,
    });
  }

  async function copyOnboardingInstructions() {
    const normalizedEmail = onboardingEmail.trim().toLowerCase();
    if (!normalizedEmail) {
      setOnboardingStatus("Add an operator email first so the instructions can reference the right teammate.");
      return;
    }

    const origin = window.location.origin;
    const loginUrl = `${origin}/login`;
    const membersUrl = `${origin}/app/workspaces/${encodeURIComponent(workspaceSlug)}/members`;
    const directoryUrl = `${origin}/app/operators?q=${encodeURIComponent(normalizedEmail)}`;
    const workspaceUrl = `${origin}/app/workspaces/${encodeURIComponent(workspaceSlug)}`;
    const message = [
      `Workspace access checklist for ${normalizedEmail}`,
      ``,
      `1. Open ${loginUrl}`,
      `2. Sign in with your operator email (${normalizedEmail}) and the shared internal password.`,
      `3. After your first sign-in succeeds, tell the workspace owner you are ready to be added as ${roleLabel(onboardingRole)}.`,
      `4. The owner can open ${membersUrl} or search for you at ${directoryUrl}.`,
      `5. Once you are added, your workspace home will be ${workspaceUrl}.`,
    ].join("\n");

    try {
      await navigator.clipboard.writeText(message);
      setOnboardingStatus("Onboarding instructions copied.");
    } catch {
      setOnboardingStatus("Clipboard access failed. You can still copy the preview text below manually.");
    }
  }

  const onboardingPreviewEmail = onboardingEmail.trim().toLowerCase() || "teammate@example.com";
  const onboardingDirectoryHref = `/app/operators?workspaceSlug=${encodeURIComponent(workspaceSlug)}&q=${encodeURIComponent(onboardingPreviewEmail)}`;

  return (
    <div className="space-y-5">
      {/* Members table */}
      <section className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
        <div className="flex items-center justify-between border-b border-border px-5 py-3">
          <h2 className="text-sm font-semibold text-foreground">Members</h2>
          <span className="text-[13px] text-muted-foreground">
            Your access:{" "}
            <span className="font-semibold text-foreground">
              {membershipMeta(data.workspace.currentUserWorkspaceRole).label}
            </span>
          </span>
        </div>
        {data.members.length === 0 ? (
          <div className="px-5 py-12 text-center text-sm text-muted-foreground">
            No members yet. Add an operator below to give this workspace a second
            admin or contributor.
          </div>
        ) : (
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-muted text-left text-[12px] uppercase tracking-[0.04em] text-muted-foreground">
                <th className="px-4 py-2.5 font-semibold">Member</th>
                <th className="px-3 py-2.5 font-semibold">Role</th>
                <th className="px-3 py-2.5 font-semibold">Joined</th>
                <th className="px-3 py-2.5 font-semibold">Default</th>
                <th className="px-4 py-2.5 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.members.map((member) => (
                <MemberRow
                  key={member.membershipId}
                  workspaceSlug={workspaceSlug}
                  member={member}
                  canManageMembers={data.workspace.canManageMembers}
                />
              ))}
            </tbody>
          </table>
        )}
      </section>

      {/* Add existing operator */}
      <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-foreground">
          Add an existing operator
        </h2>
        <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
          Use this for operators who already exist in the internal auth system. If
          they have never signed in before, create an invite above instead.
        </p>

        {data.workspace.canManageMembers ? (
          <form
            className="mt-4 grid gap-3 rounded-md border border-border bg-muted/40 p-4 lg:grid-cols-[minmax(0,1fr)_180px_auto] lg:items-end"
            onSubmit={addMember}
          >
            <label className="space-y-1.5">
              <span className={labelClass}>Operator email</span>
              <Input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="teammate@example.com"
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
                <option value="MEMBER">{roleLabel("MEMBER")}</option>
                <option value="ADMIN">{roleLabel("ADMIN")}</option>
              </select>
            </label>

            <Button type="submit" disabled={isPending || email.trim().length < 3}>
              {isPending ? "Adding..." : "Add operator"}
            </Button>
          </form>
        ) : (
          <p className="mt-4 rounded-md border border-warn/40 bg-warn-soft px-4 py-3 text-sm text-warn">
            You can view the roster, but only workspace owners can add, change, or
            remove members.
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
      </section>

      {/* Onboard a new operator */}
      <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Onboard a new operator
            </h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
              The operator signs in once with their own email, then you can add
              them from this roster or from the global operator directory.
            </p>
          </div>
          <Link
            href={onboardingDirectoryHref}
            className="inline-flex h-9 items-center rounded-md border border-input bg-card px-3 text-[13px] font-medium text-foreground transition hover:bg-muted"
          >
            Open directory filter
          </Link>
        </div>

        <div className="mt-4 grid gap-3 rounded-md border border-border bg-muted/40 p-4 lg:grid-cols-[minmax(0,1fr)_180px_auto] lg:items-end">
          <label className="space-y-1.5">
            <span className={labelClass}>Operator email</span>
            <Input
              type="email"
              value={onboardingEmail}
              onChange={(event) => {
                setOnboardingEmail(event.target.value);
                setOnboardingStatus(null);
              }}
              placeholder="future-operator@example.com"
            />
          </label>

          <label className="space-y-1.5">
            <span className={labelClass}>Planned role</span>
            <select
              value={onboardingRole}
              onChange={(event) => {
                setOnboardingRole(event.target.value as WorkspaceMemberRoleOption);
                setOnboardingStatus(null);
              }}
              className={fieldClass}
            >
              <option value="MEMBER">{roleLabel("MEMBER")}</option>
              <option value="ADMIN">{roleLabel("ADMIN")}</option>
            </select>
          </label>

          <Button type="button" variant="outline" onClick={copyOnboardingInstructions}>
            Copy instructions
          </Button>
        </div>

        <div className="mt-3 rounded-md border border-border bg-muted/40 px-4 py-3 text-sm leading-7 text-muted-foreground">
          <p className="font-medium text-foreground">Preview</p>
          <p className="mt-1">
            1. Open the login page and sign in with {onboardingPreviewEmail} plus
            the shared internal password.
          </p>
          <p>
            2. After the first sign-in, search for {onboardingPreviewEmail} in the
            operator directory or add them from this members page.
          </p>
          <p>
            3. Attach them to this workspace as {roleLabel(onboardingRole)} so they
            can land on the workspace home.
          </p>
        </div>

        {onboardingStatus ? (
          <p className="mt-3 rounded-md border border-ok/40 bg-ok-soft px-3 py-2 text-sm text-ok">
            {onboardingStatus}
          </p>
        ) : null}
      </section>

      {/* Operator directory */}
      <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Operator directory
            </h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
              Signed-in operators across workspaces. Use this when you do not
              remember an email exactly.
            </p>
          </div>
          <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[12px] font-semibold tabular-nums text-muted-foreground">
            {data.knownOperators.length} known
          </span>
        </div>

        <div className="mt-4 grid gap-3 rounded-md border border-border bg-muted/40 p-4 lg:grid-cols-[minmax(0,1fr)_220px] lg:items-end">
          <label className="space-y-1.5">
            <span className={labelClass}>Search known operators</span>
            <Input
              value={directoryQuery}
              onChange={(event) => setDirectoryQuery(event.target.value)}
              placeholder="Search by email, name, or workspace"
            />
          </label>

          <label className="space-y-1.5">
            <span className={labelClass}>Show</span>
            <select
              value={directoryFilter}
              onChange={(event) =>
                setDirectoryFilter(event.target.value as "all" | "available" | "current")
              }
              className={fieldClass}
            >
              <option value="all">All operators</option>
              <option value="available">Not yet in this workspace</option>
              <option value="current">Already in this workspace</option>
            </select>
          </label>
        </div>

        <div className="mt-4 space-y-3">
          {filteredOperators.map((operator) => (
            <article
              key={operator.userId}
              className="rounded-md border border-border bg-muted/40 p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-foreground">
                      {operator.name || operator.email || "Signed-in operator"}
                    </span>
                    {operator.currentWorkspaceMember ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-ok-soft px-2.5 py-0.5 text-[12px] font-semibold text-ok">
                        <span className="h-1.5 w-1.5 rounded-full bg-current" />
                        In this workspace
                      </span>
                    ) : null}
                  </div>
                  <p className="text-[12.5px] tabular-nums text-muted-foreground">
                    {operator.email || "No email on file"} · signed in{" "}
                    {operator.joinedAt.slice(0, 10)} ·{" "}
                    {operator.workspaceCount} workspace
                    {operator.workspaceCount === 1 ? "" : "s"}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {operator.workspaces.map((workspace) => (
                      <span
                        key={`${operator.userId}-${workspace.workspaceSlug}`}
                        className="rounded-full bg-secondary px-2.5 py-0.5 text-[12px] font-medium text-muted-foreground"
                      >
                        {workspace.workspaceName} ·{" "}
                        {membershipMeta(workspace.role).label}
                        {workspace.isDefault ? " · default" : ""}
                      </span>
                    ))}
                  </div>
                </div>

                {data.workspace.canManageMembers ? (
                  <div className="flex flex-wrap gap-2">
                    <Link
                      href={`/app/operators/${encodeURIComponent(operator.userId)}?workspaceSlug=${encodeURIComponent(workspaceSlug)}`}
                      className="inline-flex h-9 items-center rounded-md border border-input bg-card px-3 text-[13px] font-medium text-foreground transition hover:bg-muted"
                    >
                      Open detail
                    </Link>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isPending || !operator.canAddToCurrentWorkspace || !operator.email}
                      onClick={() =>
                        submitAddMember({
                          email: operator.email || "",
                          role: "MEMBER",
                          successMessage: "Operator added as workspace member.",
                        })
                      }
                    >
                      Add as member
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={isPending || !operator.canAddToCurrentWorkspace || !operator.email}
                      onClick={() =>
                        submitAddMember({
                          email: operator.email || "",
                          role: "ADMIN",
                          successMessage: "Operator added as workspace admin.",
                        })
                      }
                    >
                      Add as admin
                    </Button>
                  </div>
                ) : null}
              </div>
            </article>
          ))}
          {filteredOperators.length === 0 ? (
            <div className="rounded-md border border-dashed border-border bg-muted/40 px-5 py-10 text-center text-sm text-muted-foreground">
              No operators match this filter. Try a different email fragment, or
              use the onboarding guide above to help a teammate sign in for the
              first time.
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}
