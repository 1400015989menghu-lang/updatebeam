import type { Metadata } from "next";
import Link from "next/link";

import { OperatorDirectoryPanel } from "@/components/workspace/operator-directory-panel";
import { getOperatorDirectoryData } from "@/lib/workspace-admin";
import { requireWorkspaceAccess } from "@/lib/workspaces";

export const metadata: Metadata = {
  title: "Operator directory",
};

export default async function OperatorDirectoryPage({
  searchParams,
}: {
  searchParams?: Promise<{ q?: string; workspaceSlug?: string }>;
}) {
  const filters = (await searchParams) || {};
  const workspaceSlug = filters.workspaceSlug?.trim();
  const access = await requireWorkspaceAccess({
    workspaceSlug,
    callbackUrl: workspaceSlug ? `/app/workspaces/${encodeURIComponent(workspaceSlug)}/members` : "/app/operators",
  });
  const data = await getOperatorDirectoryData(filters.q, access);

  const kpis = [
    { label: "Total operators", value: data.operatorCount, accent: "var(--accent-blue)" },
    { label: "Admins", value: data.adminCount, accent: "var(--primary)" },
    { label: "With workspace access", value: data.membersWithWorkspaceCount, accent: "var(--ok)" },
  ];

  return (
    <main className="min-h-screen bg-background px-6 py-8">
      <div className="mx-auto max-w-6xl space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              Operators
            </h1>
            <p className="mt-1 max-w-2xl text-[13px] text-muted-foreground">
              See who has sign-in access, how many workspaces they touch, and
              attach the right people to your workspace.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/app/workspaces/${encodeURIComponent(access.workspaceSlug)}`}
              className="inline-flex h-9 items-center rounded-md border border-input bg-card px-3 text-[13px] font-medium text-foreground transition hover:bg-muted"
            >
              Back to workspace
            </Link>
            <Link
              href="/app/workspaces"
              className="inline-flex h-9 items-center rounded-md border border-input bg-card px-3 text-[13px] font-medium text-foreground transition hover:bg-muted"
            >
              All workspaces
            </Link>
          </div>
        </div>

        {/* KPI row */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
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

        {/* Search */}
        <section className="rounded-lg border border-border bg-card p-4 shadow-sm">
          <form className="flex flex-wrap items-end gap-3">
            <label className="min-w-[260px] flex-1 space-y-1.5">
              <span className="block text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">
                Search operators
              </span>
              <input
                name="q"
                defaultValue={data.filterQuery}
                placeholder="Search by name or email"
                className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20"
              />
            </label>
            <button
              type="submit"
              className="inline-flex h-10 items-center rounded-md bg-primary px-4 text-[13px] font-medium text-primary-foreground transition hover:bg-primary/90"
            >
              Filter
            </button>
            {data.filterQuery ? (
              <Link
                href={
                  workspaceSlug
                    ? `/app/operators?workspaceSlug=${encodeURIComponent(workspaceSlug)}`
                    : "/app/operators"
                }
                className="inline-flex h-10 items-center rounded-md border border-input bg-card px-4 text-[13px] font-medium text-foreground transition hover:bg-muted"
              >
                Clear
              </Link>
            ) : null}
          </form>
        </section>

        <OperatorDirectoryPanel data={data} />
      </div>
    </main>
  );
}
