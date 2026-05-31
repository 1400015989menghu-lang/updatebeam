import Link from "next/link";
import type { Metadata } from "next";

import { ImportManifestSourcesButton } from "@/components/workspace/import-manifest-sources-button";
import { SOURCE_CATEGORY_OPTIONS, TRACKED_SOURCE_ADAPTER_OPTIONS } from "@/lib/monitoring";
import { getWorkspaceTrackedSourcesData } from "@/lib/workspace-tracked-sources";
import { requireWorkspaceAccess } from "@/lib/workspaces";

export const metadata: Metadata = {
  title: "Tracked sources",
};

function labelForCategory(value: string) {
  return SOURCE_CATEGORY_OPTIONS.find((item) => item.value === value)?.label ?? value;
}

function labelForAdapter(value: string) {
  return TRACKED_SOURCE_ADAPTER_OPTIONS.find((item) => item.value === value)?.label ?? value;
}

function labelForSort(value: string) {
  switch (value) {
    case "updated-asc":
      return "updated oldest";
    case "name-asc":
      return "name A-Z";
    case "name-desc":
      return "name Z-A";
    case "last-run-desc":
      return "last successful run";
    case "acceptance":
      return "acceptance tier";
    default:
      return "updated newest";
  }
}

function stateBadge(stateLabel: string) {
  switch (stateLabel) {
    case "Public live":
      return "bg-ok-soft text-ok";
    case "Internal only":
      return "bg-info-soft text-info";
    case "Paused public":
      return "bg-warn-soft text-warn";
    default:
      return "bg-secondary text-muted-foreground";
  }
}

function acceptanceBadge(acceptanceTier: string) {
  switch (acceptanceTier) {
    case "stable":
      return "bg-ok-soft text-ok";
    case "observe":
      return "bg-warn-soft text-warn";
    default:
      return "bg-danger-soft text-danger";
  }
}

const fieldClass =
  "h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20";
const labelClass =
  "block text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground";

export default async function WorkspaceTrackedSourcesPage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceSlug: string }>;
  searchParams: Promise<{
    state?: string;
    slug?: string;
    acceptance?: string;
    reviewMode?: string;
    manifestSync?: string;
    category?: string;
    adapter?: string;
    sort?: string;
  }>;
}) {
  const [{ workspaceSlug }, filters] = await Promise.all([params, searchParams]);
  await requireWorkspaceAccess({
    workspaceSlug,
    callbackUrl: `/app/workspaces/${encodeURIComponent(workspaceSlug)}/tracked-sources`,
  });
  const data = await getWorkspaceTrackedSourcesData(
    filters.state,
    filters.slug,
    filters.acceptance,
    filters.reviewMode,
    filters.manifestSync,
    filters.category,
    filters.adapter,
    filters.sort,
  );

  const trackedSourcesBase = `/app/workspaces/${encodeURIComponent(workspaceSlug)}/tracked-sources`;

  const hasFilters =
    Boolean(data.filterAcceptance) ||
    Boolean(data.filterReviewMode) ||
    Boolean(data.filterManifestSync) ||
    Boolean(data.filterCategory) ||
    Boolean(data.filterAdapter) ||
    data.filterSort !== "updated-desc";

  return (
    <div className="space-y-5">
      {/* Action row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-3xl text-[13px] leading-6 text-muted-foreground">
          Registry of every monitored source in this workspace. Review which sources are active and
          public, and import any candidates the manifest still expects.
        </p>
        <Link
          href={`/app/workspaces/${encodeURIComponent(workspaceSlug)}/source-requests`}
          className="inline-flex h-9 items-center rounded-md border border-input bg-card px-3 text-[13px] font-medium text-foreground transition hover:bg-muted"
        >
          Source request inbox
        </Link>
      </div>

      {/* KPI row */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {data.stats.map((item) => (
          <div
            key={item.label}
            className="flex flex-col rounded-lg border border-border bg-card p-4 shadow-sm"
          >
            <div className="text-[12.5px] font-medium leading-snug text-muted-foreground">
              {item.label}
            </div>
            <div className="mt-auto pt-2.5 text-[22px] font-semibold tabular-nums text-foreground">
              {item.value}
            </div>
          </div>
        ))}
      </div>

      {/* Filter bar */}
      <section className="rounded-lg border border-border bg-card p-4 shadow-sm">
        <form className="grid gap-3 lg:grid-cols-4">
          <label className="space-y-1.5">
            <span className={labelClass}>State</span>
            <select name="state" defaultValue={data.filterState} className={fieldClass}>
              <option value="">All states</option>
              <option value="draft">Draft / internal</option>
              <option value="active">Active automation</option>
              <option value="public">Public catalog</option>
            </select>
          </label>

          <label className="space-y-1.5">
            <span className={labelClass}>Slug contains</span>
            <input
              name="slug"
              defaultValue={data.filterSlug}
              placeholder="Search by slug"
              className={fieldClass}
            />
          </label>

          <label className="space-y-1.5">
            <span className={labelClass}>Acceptance</span>
            <select name="acceptance" defaultValue={data.filterAcceptance} className={fieldClass}>
              <option value="">All acceptance tiers</option>
              <option value="stable">Stable</option>
              <option value="observe">Observe</option>
              <option value="unstable">Unstable</option>
            </select>
          </label>

          <label className="space-y-1.5">
            <span className={labelClass}>Review mode</span>
            <select name="reviewMode" defaultValue={data.filterReviewMode} className={fieldClass}>
              <option value="">All review modes</option>
              <option value="automatic">Automatic</option>
              <option value="hybrid">Hybrid</option>
              <option value="review-only">Review only</option>
            </select>
          </label>

          <label className="space-y-1.5">
            <span className={labelClass}>Manifest sync</span>
            <select name="manifestSync" defaultValue={data.filterManifestSync} className={fieldClass}>
              <option value="">All registry items</option>
              <option value="manifest">Manifest-backed</option>
              <option value="custom">Custom registry only</option>
            </select>
          </label>

          <label className="space-y-1.5">
            <span className={labelClass}>Category</span>
            <select name="category" defaultValue={data.filterCategory} className={fieldClass}>
              <option value="">All categories</option>
              {SOURCE_CATEGORY_OPTIONS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5">
            <span className={labelClass}>Adapter</span>
            <select name="adapter" defaultValue={data.filterAdapter} className={fieldClass}>
              <option value="">All adapters</option>
              {TRACKED_SOURCE_ADAPTER_OPTIONS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5">
            <span className={labelClass}>Sort</span>
            <select name="sort" defaultValue={data.filterSort} className={fieldClass}>
              <option value="updated-desc">Updated newest</option>
              <option value="updated-asc">Updated oldest</option>
              <option value="name-asc">Name A-Z</option>
              <option value="name-desc">Name Z-A</option>
              <option value="last-run-desc">Last successful run</option>
              <option value="acceptance">Acceptance tier</option>
            </select>
          </label>

          <div className="flex items-end gap-2 lg:col-span-4">
            <button
              type="submit"
              className="inline-flex h-10 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition hover:bg-primary/90"
            >
              Apply filters
            </button>
            <Link
              href={trackedSourcesBase}
              className="inline-flex h-10 items-center rounded-md border border-input bg-card px-4 text-sm font-medium text-foreground transition hover:bg-muted"
            >
              Reset
            </Link>
          </div>
        </form>
      </section>

      {/* Manifest sync */}
      <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-foreground">Manifest sync</h2>
            <p className="mt-1 max-w-3xl text-[12.5px] leading-6 text-muted-foreground">
              The manifest defines the candidate sources we expect in the registry. Importing only
              creates missing entries and leaves operator-edited records untouched.
            </p>
          </div>
          <ImportManifestSourcesButton missingCount={data.manifestSummary.missingCount} />
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {[
            { label: "Configured", value: data.manifestSummary.configuredCount },
            { label: "Imported", value: data.manifestSummary.importedCount },
            { label: "Missing", value: data.manifestSummary.missingCount },
            { label: "Stable", value: data.manifestSummary.stableCount },
            { label: "Observe", value: data.manifestSummary.observeCount },
            { label: "Unstable", value: data.manifestSummary.unstableCount },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-md border border-border bg-muted/40 px-3 py-2.5"
            >
              <dt className="text-[12px] text-muted-foreground">{item.label}</dt>
              <dd className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">
                {item.value}
              </dd>
            </div>
          ))}
        </dl>

        {data.missingManifestItems.length ? (
          <div className="mt-5 overflow-hidden rounded-md border border-border">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-muted text-left text-[12px] uppercase tracking-[0.04em] text-muted-foreground">
                  <th className="px-4 py-2.5 font-semibold">Source not yet imported</th>
                  <th className="px-4 py-2.5 font-semibold">Acceptance</th>
                  <th className="px-4 py-2.5 font-semibold">Review mode</th>
                </tr>
              </thead>
              <tbody>
                {data.missingManifestItems.map((item) => (
                  <tr key={item.slug} className="border-t border-border hover:bg-muted/50">
                    <td className="px-4 py-3">
                      <div className="font-medium text-foreground">{item.name}</div>
                      <div className="mt-0.5 text-[12px] text-muted-foreground">{item.slug}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${acceptanceBadge(item.acceptanceTier)}`}
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-current" />
                        {item.acceptanceLabel}
                      </span>
                    </td>
                    <td className="px-4 py-3 capitalize text-muted-foreground">{item.reviewMode}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="mt-5 rounded-md border border-dashed border-border bg-muted/40 px-4 py-8 text-center text-sm text-muted-foreground">
            All manifest sources are already imported into the registry.
          </div>
        )}
      </section>

      {/* Registry table */}
      <section className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3">
          <h2 className="text-sm font-semibold text-foreground">Tracked source registry</h2>
          {hasFilters ? (
            <span className="text-[12.5px] text-muted-foreground">
              Filtered
              {data.filterAcceptance ? ` by ${data.filterAcceptance}` : ""}
              {data.filterReviewMode ? ` / ${data.filterReviewMode}` : ""}
              {data.filterManifestSync === "manifest" ? " / manifest-backed" : ""}
              {data.filterManifestSync === "custom" ? " / custom items" : ""}
              {data.filterCategory ? ` / ${labelForCategory(data.filterCategory)}` : ""}
              {data.filterAdapter ? ` / ${labelForAdapter(data.filterAdapter)}` : ""}
              {data.filterSort !== "updated-desc" ? ` / sorted by ${labelForSort(data.filterSort)}` : ""}
            </span>
          ) : null}
        </div>

        {data.items.length ? (
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-muted text-left text-[12px] uppercase tracking-[0.04em] text-muted-foreground">
                <th className="px-5 py-2.5 font-semibold">Name</th>
                <th className="px-3 py-2.5 font-semibold">Category</th>
                <th className="px-3 py-2.5 font-semibold">Cadence</th>
                <th className="px-3 py-2.5 font-semibold">Visibility</th>
                <th className="px-3 py-2.5 font-semibold">Acceptance</th>
                <th className="px-3 py-2.5 text-right font-semibold">Updates</th>
                <th className="px-3 py-2.5 text-right font-semibold">Reviews</th>
                <th className="px-3 py-2.5 font-semibold">Last run</th>
                <th className="px-5 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {data.items.map((item) => (
                <tr key={item.id} className="border-t border-border hover:bg-muted/50">
                  <td className="px-5 py-3">
                    <Link
                      href={`${trackedSourcesBase}/${encodeURIComponent(item.slug)}`}
                      className="font-medium text-foreground hover:text-primary"
                    >
                      {item.name}
                    </Link>
                    <div className="mt-0.5 text-[12px] text-muted-foreground">{item.adapterLabel}</div>
                  </td>
                  <td className="px-3 py-3 text-muted-foreground">{item.categoryLabel}</td>
                  <td className="px-3 py-3 text-muted-foreground">{item.automationMode}</td>
                  <td className="px-3 py-3">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${stateBadge(item.stateLabel)}`}
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-current" />
                      {item.stateLabel}
                    </span>
                  </td>
                  <td className="px-3 py-3">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${acceptanceBadge(item.acceptanceTier)}`}
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-current" />
                      {item.acceptanceLabel}
                    </span>
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums text-foreground">
                    {item.updateCount}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums text-foreground">
                    {item.reviewItemCount}
                  </td>
                  <td className="px-3 py-3 tabular-nums text-muted-foreground">
                    {item.lastSuccessfulRunAt ? item.lastSuccessfulRunAt.slice(0, 10) : "Not yet"}
                  </td>
                  <td className="px-5 py-3 text-right whitespace-nowrap">
                    <Link
                      href={`${trackedSourcesBase}/${encodeURIComponent(item.slug)}`}
                      className="text-[13px] font-medium text-primary hover:underline"
                    >
                      Open
                    </Link>
                    {item.isPublic ? (
                      <>
                        <span className="px-1.5 text-muted-foreground">·</span>
                        <Link
                          href={`/sources/${encodeURIComponent(item.slug)}`}
                          className="text-[13px] font-medium text-primary hover:underline"
                        >
                          Public
                        </Link>
                      </>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="px-6 py-16 text-center text-sm text-muted-foreground">
            No tracked sources matched the current filters.
          </div>
        )}
      </section>
    </div>
  );
}
