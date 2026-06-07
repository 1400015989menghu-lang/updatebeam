import type { Metadata } from "next";
import Link from "next/link";

import { WorkspaceInviteManager } from "@/components/workspace/workspace-invite-manager";
import { WorkspaceMembersManager } from "@/components/workspace/workspace-members-manager";
import { getWorkspaceMembersData } from "@/lib/workspace-admin";
import { requireWorkspaceAccess } from "@/lib/workspaces";

export const metadata: Metadata = {
  title: "Workspace members",
};

export default async function WorkspaceMembersPage({
  params,
}: {
  params: Promise<{ workspaceSlug: string }>;
}) {
  const { workspaceSlug } = await params;
  const access = await requireWorkspaceAccess({
    workspaceSlug,
    callbackUrl: `/app/workspaces/${encodeURIComponent(workspaceSlug)}/members`,
  });

  const data = await getWorkspaceMembersData(workspaceSlug, access);
  if (!data) {
    return null;
  }

  const pendingInvites = data.invites.filter(
    (invite) => invite.status === "PENDING",
  ).length;

  return (
    <div className="space-y-5">
      {/* Summary + actions */}
      <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-foreground">
              Members in {data.workspace.name}
            </h1>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
              Add signed-in operators, adjust workspace roles, and manage invites
              without leaving the workspace shell.
            </p>
            <div className="mt-3 flex flex-wrap gap-4 text-sm">
              <span className="text-muted-foreground">
                Members{" "}
                <span className="font-semibold tabular-nums text-foreground">
                  {data.members.length}
                </span>
              </span>
              <span className="text-muted-foreground">
                Pending invitations{" "}
                <span className="font-semibold tabular-nums text-foreground">
                  {pendingInvites}
                </span>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link
              href={`/app/workspaces/${encodeURIComponent(workspaceSlug)}`}
              className="inline-flex h-9 items-center rounded-md border border-input bg-card px-3 text-[13px] font-medium text-foreground transition hover:bg-muted"
            >
              Back to overview
            </Link>
            <Link
              href="/app/workspaces"
              className="inline-flex h-9 items-center rounded-md border border-input bg-card px-3 text-[13px] font-medium text-foreground transition hover:bg-muted"
            >
              All workspaces
            </Link>
          </div>
        </div>
      </section>

      <WorkspaceInviteManager
        workspaceSlug={workspaceSlug}
        workspaceName={data.workspace.name}
        canManageMembers={data.workspace.canManageMembers}
        invites={data.invites}
      />

      <WorkspaceMembersManager workspaceSlug={workspaceSlug} data={data} />
    </div>
  );
}
