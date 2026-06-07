import Link from "next/link";
import type { Metadata } from "next";

import { PaginatedList } from "@/components/ui/pagination";
import { SourceRequestActionCard } from "@/components/workspace/source-request-action-card";
import { getSourceRequestInboxData } from "@/lib/workspace-inbox";
import { requireWorkspaceAccess } from "@/lib/workspaces";

export const metadata: Metadata = {
  title: "Source requests",
};

export default async function WorkspaceSourceRequestsPage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceSlug: string }>;
  searchParams: Promise<{ status?: string }>;
}) {
  const [{ workspaceSlug }, filters] = await Promise.all([params, searchParams]);
  await requireWorkspaceAccess({
    workspaceSlug,
    callbackUrl: `/app/workspaces/${encodeURIComponent(workspaceSlug)}/source-requests`,
  });
  const data = await getSourceRequestInboxData(filters.status);

  const fieldClass =
    "h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20";
  const labelClass =
    "block text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground";

  return (
    <div className="space-y-5">
      {/* Header + KPIs */}
      <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
        <h1 className="text-lg font-semibold tracking-tight text-foreground">
          Requested sources from the public site
        </h1>
        <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
          One internal place to review incoming source demand before it becomes
          tracking work, adapter work, or a roadmap decision.
        </p>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
          {data.stats.map((item) => (
            <div
              key={item.label}
              className="rounded-md border border-border bg-muted/40 px-3 py-2.5"
            >
              <div className="text-[12px] text-muted-foreground">
                {item.label}
              </div>
              <div className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">
                {item.value}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Filter */}
      <section className="rounded-lg border border-border bg-card p-4 shadow-sm">
        <form className="flex flex-wrap items-end gap-3">
          <label className="space-y-1.5">
            <span className={labelClass}>Status</span>
            <select
              name="status"
              defaultValue={data.filterStatus}
              className={`${fieldClass} min-w-[220px]`}
            >
              <option value="">All statuses</option>
              <option value="new">New</option>
              <option value="reviewing">Reviewing</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
              <option value="implemented">Implemented</option>
            </select>
          </label>
          <button
            type="submit"
            className="inline-flex h-10 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition hover:bg-primary/90"
          >
            Apply filter
          </button>
          <Link
            href={`/app/workspaces/${encodeURIComponent(workspaceSlug)}/source-requests`}
            className="inline-flex h-10 items-center rounded-md border border-input bg-card px-4 text-sm font-medium text-foreground transition hover:bg-muted"
          >
            Reset
          </Link>
        </form>
      </section>

      <section className="space-y-4">
        <PaginatedList
          initialPageSize={20}
          items={data.items.map((item) => (
            <SourceRequestActionCard
              key={item.id}
              item={item}
              workspaceSlug={workspaceSlug}
              trackedSourceOptions={data.trackedSourceOptions}
            />
          ))}
          emptyState={
            <div className="rounded-lg border border-dashed border-border bg-card px-6 py-16 text-center text-sm text-muted-foreground">
              No source requests matched the current filter.
            </div>
          }
        />
      </section>
    </div>
  );
}
