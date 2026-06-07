import Link from "next/link";

import { SignOutButton } from "@/components/auth/sign-out-button";
import { WorkspaceNav } from "@/components/workspace/workspace-nav";
import { WorkspaceSwitcher } from "@/components/workspace/workspace-switcher";
import { listUserWorkspaceMemberships, requireWorkspaceAccess } from "@/lib/workspaces";

function roleLabel(role: string) {
  const normalized = role.toLowerCase();
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

export default async function WorkspaceLayout({
  children,
  params,
}: Readonly<{
  children: React.ReactNode;
  params: Promise<{ workspaceSlug: string }>;
}>) {
  const { workspaceSlug } = await params;
  const access = await requireWorkspaceAccess({
    workspaceSlug,
    callbackUrl: `/app/workspaces/${encodeURIComponent(workspaceSlug)}`,
  });
  const memberships = await listUserWorkspaceMemberships(access.userId);

  return (
    <div className="min-h-screen bg-muted text-foreground">
      <div className="mx-auto grid max-w-[1440px] gap-0 lg:grid-cols-[248px_1fr]">
        {/* ---------- Sidebar ---------- */}
        <aside className="flex flex-col border-r border-border bg-card lg:sticky lg:top-0 lg:h-screen">
          <div className="flex items-center gap-2.5 border-b border-border bg-primary px-5 py-4 text-primary-foreground">
            <span className="grid h-7 w-7 place-items-center rounded-[6px] bg-white/15 text-[13px] font-bold">
              UB
            </span>
            <span className="text-[15px] font-semibold tracking-tight">UpdateBeam</span>
          </div>

          <div className="border-b border-border px-4 py-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
              Workspace
            </p>
            <h1 className="mt-1 truncate text-base font-semibold tracking-tight text-foreground">
              {access.workspaceName}
            </h1>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Role: {roleLabel(access.workspaceRole)}
            </p>
            <div className="mt-3">
              <WorkspaceSwitcher
                memberships={memberships}
                currentWorkspaceSlug={access.workspaceSlug}
                heading="Switch workspace"
                compact
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-3 py-4">
            <WorkspaceNav workspaceSlug={access.workspaceSlug} />
          </div>

          <div className="border-t border-border px-4 py-3">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-xs text-muted-foreground">
                {access.email || access.name || "Internal operator"}
              </span>
              <SignOutButton />
            </div>
          </div>
        </aside>

        {/* ---------- Main ---------- */}
        <div className="flex min-w-0 flex-col">
          <header className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-border bg-card px-7 py-3">
            <span className="text-sm text-muted-foreground">Team workspace</span>
            <div className="flex items-center gap-2">
              <Link
                href="/app/workspaces"
                className="inline-flex h-8 items-center rounded-md border border-input bg-card px-3 text-[13px] font-medium text-foreground transition hover:bg-muted"
              >
                All workspaces
              </Link>
              <Link
                href="/internal/review-queue"
                className="inline-flex h-8 items-center rounded-md border border-input bg-card px-3 text-[13px] font-medium text-foreground transition hover:bg-muted"
              >
                Review queue
              </Link>
            </div>
          </header>

          <main className="min-w-0 flex-1 px-7 py-6">{children}</main>
        </div>
      </div>
    </div>
  );
}
