import type { Metadata } from "next";
import Link from "next/link";

import { CreateWorkspaceForm } from "@/components/workspace/create-workspace-form";
import { WorkspaceSwitcher } from "@/components/workspace/workspace-switcher";
import { getOperatorDirectoryData } from "@/lib/workspace-admin";
import { listUserWorkspaceMemberships, requireWorkspaceAccess } from "@/lib/workspaces";

export const metadata: Metadata = {
  title: "Workspace directory",
};

export default async function WorkspaceDirectoryPage() {
  const access = await requireWorkspaceAccess({
    callbackUrl: "/app/workspaces",
  });
  const memberships = await listUserWorkspaceMemberships(access.userId);
  const operatorDirectory = await getOperatorDirectoryData();
  const teamWorkspaceCount = memberships.filter((item) => item.workspaceType === "TEAM").length;
  const personalWorkspaceCount = memberships.length - teamWorkspaceCount;
  const ownerWorkspaceCount = memberships.filter((item) => item.workspaceRole === "OWNER").length;
  const pendingInviteCount = memberships.reduce(
    (total, membership) => total + membership.pendingInviteCount,
    0,
  );

  const kpis = [
    { label: "Total workspaces", value: memberships.length, accent: "var(--accent-blue)" },
    { label: "Team workspaces", value: teamWorkspaceCount, accent: "var(--primary)" },
    { label: "Personal", value: personalWorkspaceCount, accent: "var(--primary)" },
    { label: "Where you are Owner", value: ownerWorkspaceCount, accent: "var(--ok)" },
  ];

  return (
    <main className="min-h-screen bg-background px-6 py-8">
      <div className="mx-auto max-w-6xl space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              All workspaces
            </h1>
            <p className="mt-1 text-[13px] text-muted-foreground">
              Switch between your operating lanes, create a new team workspace,
              and see where invitations are still pending.
            </p>
          </div>
          <Link
            href="/app/operators"
            className="inline-flex h-9 items-center rounded-md border border-input bg-card px-3 text-[13px] font-medium text-foreground transition hover:bg-muted"
          >
            Operator directory
          </Link>
        </div>

        {/* KPI row */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {kpis.map((kpi) => (
            <div
              key={kpi.label}
              className="flex flex-col rounded-lg border border-border bg-card p-4 shadow-sm"
              style={{ borderLeft: `3px solid ${kpi.accent}` }}
            >
              <div className="text-[12.5px] font-medium leading-snug text-muted-foreground">
                {kpi.label}
              </div>
              <div className="mt-auto pt-2.5 text-[22px] font-semibold tabular-nums text-foreground">
                {kpi.value}
              </div>
            </div>
          ))}
        </div>

        {pendingInviteCount > 0 ? (
          <div className="rounded-md border border-info/40 bg-info-soft px-4 py-2.5 text-sm text-info">
            {pendingInviteCount} pending invitation
            {pendingInviteCount === 1 ? "" : "s"} across your workspaces. Open a
            workspace&apos;s members page to manage them.
          </div>
        ) : null}

        {/* Directory + create */}
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(320px,0.8fr)]">
          <WorkspaceSwitcher
            memberships={memberships}
            currentWorkspaceSlug={access.workspaceSlug}
          />
          <CreateWorkspaceForm />
        </div>

        {/* Operator directory link card */}
        <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Operator directory
              </h2>
              <p className="mt-1 max-w-2xl text-[12.5px] leading-6 text-muted-foreground">
                {operatorDirectory.operatorCount} operator
                {operatorDirectory.operatorCount === 1 ? "" : "s"} have sign-in
                access. Attach someone to a workspace without remembering their
                exact email first.
              </p>
            </div>
            <Link
              href="/app/operators"
              className="inline-flex h-9 items-center rounded-md border border-input bg-card px-3 text-[13px] font-medium text-foreground transition hover:bg-muted"
            >
              Open operator directory
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}
