import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { OperatorCurrentWorkspaceActions } from "@/components/workspace/operator-current-workspace-actions";
import { getOperatorDetailData } from "@/lib/workspace-admin";
import { requireWorkspaceAccess } from "@/lib/workspaces";

export const metadata: Metadata = {
  title: "Operator profile",
};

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

function initials(value: string) {
  const parts = value.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return "OP";
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default async function OperatorDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ userId: string }>;
  searchParams?: Promise<{ workspaceSlug?: string }>;
}) {
  const { userId } = await params;
  const filters = (await searchParams) || {};
  const workspaceSlug = filters.workspaceSlug?.trim();
  const access = await requireWorkspaceAccess({
    workspaceSlug,
    callbackUrl: workspaceSlug ? `/app/workspaces/${encodeURIComponent(workspaceSlug)}/members` : "/app/operators",
  });
  const data = await getOperatorDetailData(userId, access);

  if (!data) {
    notFound();
  }

  const operator = data.operator;
  const displayName = operator.name || operator.email || "Signed-in operator";
  const defaultWorkspace = operator.workspaces.find((workspace) => workspace.isDefault);
  const backToDirectoryHref = workspaceSlug
    ? `/app/operators?workspaceSlug=${encodeURIComponent(workspaceSlug)}`
    : "/app/operators";

  return (
    <main className="min-h-screen bg-background px-6 py-8">
      <div className="mx-auto max-w-5xl space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              Operator profile
            </h1>
            <p className="mt-1 text-[13px] text-muted-foreground">
              Review account details and workspace access for this operator.
            </p>
          </div>
          <Link
            href={backToDirectoryHref}
            className="inline-flex h-9 items-center rounded-md border border-input bg-card px-3 text-[13px] font-medium text-foreground transition hover:bg-muted"
          >
            Back to operators
          </Link>
        </div>

        <div className="grid gap-5 xl:grid-cols-[1fr_320px]">
          {/* MAIN */}
          <div className="space-y-5">
            {/* Identity */}
            <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
              <div className="flex items-center gap-4">
                <div className="grid h-[52px] w-[52px] flex-none place-items-center rounded-full bg-accent text-lg font-bold text-accent-foreground">
                  {initials(displayName)}
                </div>
                <div className="min-w-0">
                  <div className="truncate text-lg font-semibold text-foreground">
                    {displayName}
                  </div>
                  <div className="truncate text-[13px] text-muted-foreground">
                    {operator.email || "No email available"}
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${operator.userRole === "ADMIN" ? "bg-accent text-accent-foreground" : "bg-secondary text-muted-foreground"}`}>
                      <span className="h-1.5 w-1.5 rounded-full bg-current" />
                      {roleLabel(operator.userRole)}
                    </span>
                    {operator.internalReviewAccess ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-ok-soft px-2.5 py-0.5 text-[12px] font-semibold text-ok">
                        <span className="h-1.5 w-1.5 rounded-full bg-current" />
                        Internal review access
                      </span>
                    ) : null}
                  </div>
                </div>
              </div>
            </section>

            {/* Account */}
            <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
              <h2 className="text-sm font-semibold text-foreground">Account</h2>
              <dl className="mt-3 grid grid-cols-1 gap-x-7 gap-y-3.5 sm:grid-cols-2">
                <div>
                  <dt className="text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">
                    Name
                  </dt>
                  <dd className="mt-1 text-sm text-foreground">{operator.name || "—"}</dd>
                </div>
                <div>
                  <dt className="text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">
                    Email
                  </dt>
                  <dd className="mt-1 truncate text-sm text-foreground">
                    {operator.email || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">
                    App role
                  </dt>
                  <dd className="mt-1.5">
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${operator.userRole === "ADMIN" ? "bg-accent text-accent-foreground" : "bg-secondary text-muted-foreground"}`}>
                      <span className="h-1.5 w-1.5 rounded-full bg-current" />
                      {roleLabel(operator.userRole)}
                    </span>
                  </dd>
                </div>
                <div>
                  <dt className="text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">
                    Internal review access
                  </dt>
                  <dd className="mt-1.5">
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${operator.internalReviewAccess ? "bg-ok-soft text-ok" : "bg-secondary text-muted-foreground"}`}>
                      <span className="h-1.5 w-1.5 rounded-full bg-current" />
                      {operator.internalReviewAccess ? "Yes" : "No"}
                    </span>
                  </dd>
                </div>
                <div>
                  <dt className="text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">
                    Joined date
                  </dt>
                  <dd className="mt-1 text-sm tabular-nums text-foreground">
                    {operator.joinedAt.slice(0, 10)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">
                    Default workspace
                  </dt>
                  <dd className="mt-1 text-sm text-foreground">
                    {defaultWorkspace?.workspaceName || "Not set"}
                  </dd>
                </div>
              </dl>
            </section>

            {/* Workspace memberships */}
            <section className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
              <div className="border-b border-border px-5 py-3">
                <h2 className="text-sm font-semibold text-foreground">
                  Workspace memberships
                </h2>
              </div>
              {operator.workspaces.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-sm">
                    <thead>
                      <tr className="bg-muted text-left text-[12px] uppercase tracking-[0.04em] text-muted-foreground">
                        <th className="px-5 py-2.5 font-semibold">Workspace</th>
                        <th className="px-4 py-2.5 font-semibold">Role</th>
                        <th className="px-4 py-2.5 font-semibold">Default</th>
                        <th className="px-5 py-2.5 text-right font-semibold" />
                      </tr>
                    </thead>
                    <tbody>
                      {operator.workspaces.map((workspace) => (
                        <tr
                          key={workspace.membershipId}
                          className="border-t border-border hover:bg-muted/50"
                        >
                          <td className="px-5 py-3 font-medium text-foreground">
                            {workspace.workspaceName}
                          </td>
                          <td className="px-4 py-3">
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-2.5 py-0.5 text-[12px] font-semibold text-muted-foreground">
                              <span className="h-1.5 w-1.5 rounded-full bg-current" />
                              {roleLabel(workspace.role)}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            {workspace.isDefault ? (
                              <span className="inline-flex items-center gap-1.5 rounded-full bg-accent px-2.5 py-0.5 text-[12px] font-semibold text-accent-foreground">
                                <span className="h-1.5 w-1.5 rounded-full bg-current" />
                                Default
                              </span>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </td>
                          <td className="px-5 py-3 text-right">
                            <Link
                              href={`/app/workspaces/${encodeURIComponent(workspace.workspaceSlug)}`}
                              className="text-[13px] font-medium text-primary hover:underline"
                            >
                              Open
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="px-5 py-10 text-center text-sm text-muted-foreground">
                  This operator can sign in, but has not been attached to any
                  workspace yet.
                </div>
              )}
            </section>
          </div>

          {/* SIDE */}
          <div className="space-y-5">
            <OperatorCurrentWorkspaceActions
              operatorEmail={operator.email}
              operatorLabel={displayName}
              currentWorkspace={data.currentWorkspace}
            />

            <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
              <h2 className="text-sm font-semibold text-foreground">Summary</h2>
              <dl className="mt-3 space-y-2.5 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Workspaces</dt>
                  <dd className="font-semibold tabular-nums text-foreground">
                    {operator.workspaceCount}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Internal review access</dt>
                  <dd className="font-medium text-foreground">
                    {operator.internalReviewAccess ? "Yes" : "No"}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Default workspace</dt>
                  <dd className="truncate text-right font-medium text-foreground">
                    {defaultWorkspace?.workspaceName || "Not set"}
                  </dd>
                </div>
              </dl>
            </section>
          </div>
        </div>
      </div>
    </main>
  );
}
