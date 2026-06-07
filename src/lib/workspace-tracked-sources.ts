import {
  SOURCE_CATEGORY_OPTIONS,
  SOURCE_CATEGORY_LABELS,
  TRACKED_SOURCE_ADAPTER_OPTIONS,
  TRACKED_SOURCE_ADAPTER_LABELS,
} from "@/lib/monitoring";
import { prisma } from "@/lib/prisma";
import {
  getManifestAcceptance,
  loadSourceManifest,
  type SourceManifestAcceptanceTier,
  type SourceManifestReviewMode,
} from "@/lib/source-manifest";

type TrackedSourceFilter = "" | "draft" | "active" | "public";
type TrackedSourceManifestFilter = "" | "manifest" | "custom";
type TrackedSourceCategory = (typeof SOURCE_CATEGORY_OPTIONS)[number]["value"];
type TrackedSourceAdapter = (typeof TRACKED_SOURCE_ADAPTER_OPTIONS)[number]["value"];
type TrackedSourceSort =
  | "updated-desc"
  | "updated-asc"
  | "name-asc"
  | "name-desc"
  | "last-run-desc"
  | "acceptance";

type InboxStat = {
  label: string;
  value: number;
};

export type WorkspaceTrackedSourceItem = {
  id: string;
  slug: string;
  name: string;
  rootUrl: string;
  categoryLabel: string;
  adapterLabel: string;
  automationMode: string;
  timezone: string;
  stateLabel: string;
  createdAt: string;
  updatedAt: string;
  lastSuccessfulRunAt: string | null;
  linkedRequestCount: number;
  updateCount: number;
  reviewItemCount: number;
  isPublic: boolean;
  manifestReviewMode: string;
  acceptanceTier: string;
  acceptanceLabel: string;
};

export type WorkspaceTrackedSourcesData = {
  filterState: TrackedSourceFilter;
  filterSlug: string;
  filterAcceptance: "" | SourceManifestAcceptanceTier;
  filterReviewMode: "" | SourceManifestReviewMode;
  filterManifestSync: TrackedSourceManifestFilter;
  filterCategory: "" | TrackedSourceCategory;
  filterAdapter: "" | TrackedSourceAdapter;
  filterSort: TrackedSourceSort;
  stats: InboxStat[];
  items: WorkspaceTrackedSourceItem[];
  manifestSummary: {
    configuredCount: number;
    importedCount: number;
    missingCount: number;
    stableCount: number;
    observeCount: number;
    unstableCount: number;
  };
  missingManifestItems: Array<{
    slug: string;
    name: string;
    reviewMode: string;
    acceptanceTier: string;
    acceptanceLabel: string;
  }>;
};

const VALID_CATEGORIES = new Set<string>(SOURCE_CATEGORY_OPTIONS.map((item) => item.value));
const VALID_ADAPTERS = new Set<string>(TRACKED_SOURCE_ADAPTER_OPTIONS.map((item) => item.value));

function isoDateTimeString(value: Date | string | null | undefined) {
  if (!value) {
    return null;
  }

  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function normalizeFilterState(value: string | undefined): TrackedSourceFilter {
  if (value === "draft" || value === "active" || value === "public") {
    return value;
  }

  return "";
}

function stateLabelForSource(isActive: boolean, isPublic: boolean) {
  if (!isPublic) {
    return isActive ? "Internal only" : "Draft";
  }

  return isActive ? "Public live" : "Paused public";
}

function whereForFilterState(filterState: TrackedSourceFilter) {
  switch (filterState) {
    case "draft":
      return { isPublic: false };
    case "active":
      return { isActive: true };
    case "public":
      return { isPublic: true };
    default:
      return {};
  }
}

function normalizeAcceptanceFilter(value: string | undefined): "" | SourceManifestAcceptanceTier {
  if (value === "stable" || value === "observe" || value === "unstable") {
    return value;
  }

  return "";
}

function normalizeReviewModeFilter(value: string | undefined): "" | SourceManifestReviewMode {
  if (value === "automatic" || value === "hybrid" || value === "review-only") {
    return value;
  }

  return "";
}

function normalizeManifestFilter(value: string | undefined): TrackedSourceManifestFilter {
  if (value === "manifest" || value === "custom") {
    return value;
  }

  return "";
}

function normalizeCategoryFilter(value: string | undefined): "" | TrackedSourceCategory {
  return value && VALID_CATEGORIES.has(value) ? (value as TrackedSourceCategory) : "";
}

function normalizeAdapterFilter(value: string | undefined): "" | TrackedSourceAdapter {
  return value && VALID_ADAPTERS.has(value) ? (value as TrackedSourceAdapter) : "";
}

function normalizeSort(value: string | undefined): TrackedSourceSort {
  if (
    value === "updated-asc"
    || value === "name-asc"
    || value === "name-desc"
    || value === "last-run-desc"
    || value === "acceptance"
  ) {
    return value;
  }

  return "updated-desc";
}

function matchesAcceptanceFilter(
  acceptanceTier: SourceManifestAcceptanceTier,
  filterAcceptance: "" | SourceManifestAcceptanceTier,
) {
  return !filterAcceptance || acceptanceTier === filterAcceptance;
}

function matchesReviewModeFilter(
  reviewMode: SourceManifestReviewMode,
  filterReviewMode: "" | SourceManifestReviewMode,
) {
  return !filterReviewMode || reviewMode === filterReviewMode;
}

export async function getWorkspaceTrackedSourcesData(
  state?: string,
  slug?: string,
  acceptance?: string,
  reviewMode?: string,
  manifestSync?: string,
  category?: string,
  adapter?: string,
  sort?: string,
): Promise<WorkspaceTrackedSourcesData> {
  const filterState = normalizeFilterState(state);
  const filterSlug = slug?.trim().toLowerCase() || "";
  const filterAcceptance = normalizeAcceptanceFilter(acceptance);
  const filterReviewMode = normalizeReviewModeFilter(reviewMode);
  const filterManifestSync = normalizeManifestFilter(manifestSync);
  const filterCategory = normalizeCategoryFilter(category);
  const filterAdapter = normalizeAdapterFilter(adapter);
  const filterSort = normalizeSort(sort);
  const where = {
    ...whereForFilterState(filterState),
    ...(filterCategory ? { category: filterCategory } : {}),
    ...(filterAdapter ? { adapterType: filterAdapter } : {}),
    ...(filterSlug
      ? {
          slug: {
            contains: filterSlug,
          },
        }
      : {}),
  };

  const [manifest, allTrackedSourceSlugs, allCount, draftCount, activeCount, publicCount, items] = await Promise.all([
    loadSourceManifest(),
    prisma.trackedSource.findMany({
      select: {
        slug: true,
      },
    }),
    prisma.trackedSource.count(),
    prisma.trackedSource.count({ where: { isPublic: false } }),
    prisma.trackedSource.count({ where: { isActive: true } }),
    prisma.trackedSource.count({ where: { isPublic: true } }),
    prisma.trackedSource.findMany({
      where,
      orderBy: [{ updatedAt: "desc" }],
      take: 40,
      include: {
        _count: {
          select: {
            sourceSubmissions: true,
            updates: true,
            reviewItems: true,
          },
        },
      },
    }),
  ]);

  const importedSlugSet = new Set(allTrackedSourceSlugs.map((item) => item.slug));
  const missingManifestItems = manifest
    .filter((item) => !importedSlugSet.has(item.slug))
    .filter((item) => !filterCategory || item.category === filterCategory)
    .filter((item) => !filterAdapter || item.adapterType === filterAdapter)
    .filter((item) => matchesReviewModeFilter(item.reviewMode, filterReviewMode))
    .filter((item) => matchesAcceptanceFilter(getManifestAcceptance(item.slug, item.reviewMode).tier, filterAcceptance))
    .slice(0, 6)
    .map((item) => ({
      ...((): { acceptanceTier: string; acceptanceLabel: string } => {
        const acceptance = getManifestAcceptance(item.slug, item.reviewMode);
        return {
          acceptanceTier: acceptance.tier,
          acceptanceLabel: acceptance.label,
        };
      })(),
      slug: item.slug,
      name: item.name,
      reviewMode: item.reviewMode,
    }));

  let stableCount = 0;
  let observeCount = 0;
  let unstableCount = 0;
  for (const entry of manifest) {
    const acceptance = getManifestAcceptance(entry.slug, entry.reviewMode);
    if (acceptance.tier === "stable") {
      stableCount += 1;
    } else if (acceptance.tier === "observe") {
      observeCount += 1;
    } else {
      unstableCount += 1;
    }
  }

  return {
    filterState,
    filterSlug,
    stats: [
      { label: "All tracked sources", value: allCount },
      { label: "Draft or internal", value: draftCount },
      { label: "Active automation", value: activeCount },
      { label: "Public in catalog", value: publicCount },
    ],
    manifestSummary: {
      configuredCount: manifest.length,
      importedCount: manifest.filter((item) => importedSlugSet.has(item.slug)).length,
      missingCount: manifest.filter((item) => !importedSlugSet.has(item.slug)).length,
      stableCount,
      observeCount,
      unstableCount,
    },
    missingManifestItems,
    filterAcceptance,
    filterReviewMode,
    filterManifestSync,
    filterCategory,
    filterAdapter,
    filterSort,
    items: items
      .map((item) => {
        const manifestEntry = manifest.find((entry) => entry.slug === item.slug);
        const reviewModeForItem = manifestEntry?.reviewMode || "automatic";
        const acceptanceForItem = getManifestAcceptance(item.slug, reviewModeForItem);
        return {
          manifestEntry,
          item: {
            manifestReviewMode: reviewModeForItem,
            acceptanceTier: acceptanceForItem.tier,
            acceptanceLabel: acceptanceForItem.label,
            id: item.id,
            slug: item.slug,
            name: item.name,
            rootUrl: item.rootUrl,
            categoryLabel: SOURCE_CATEGORY_LABELS[item.category] || item.category,
            adapterLabel: TRACKED_SOURCE_ADAPTER_LABELS[item.adapterType] || item.adapterType,
            automationMode: item.automationMode,
            timezone: item.timezone,
            stateLabel: stateLabelForSource(item.isActive, item.isPublic),
            createdAt: isoDateTimeString(item.createdAt) || "",
            updatedAt: isoDateTimeString(item.updatedAt) || "",
            lastSuccessfulRunAt: isoDateTimeString(item.lastSuccessfulRunAt),
            linkedRequestCount: item._count.sourceSubmissions,
            updateCount: item._count.updates,
            reviewItemCount: item._count.reviewItems,
            isPublic: item.isPublic,
          } satisfies WorkspaceTrackedSourceItem,
        };
      })
      .filter(({ item }) => matchesAcceptanceFilter(item.acceptanceTier as SourceManifestAcceptanceTier, filterAcceptance))
      .filter(({ item }) => matchesReviewModeFilter(item.manifestReviewMode as SourceManifestReviewMode, filterReviewMode))
      .filter(({ manifestEntry }) =>
        filterManifestSync === "manifest"
          ? Boolean(manifestEntry)
          : filterManifestSync === "custom"
            ? !manifestEntry
            : true,
      )
      .sort((left, right) => {
        if (filterSort === "updated-asc") {
          return left.item.updatedAt.localeCompare(right.item.updatedAt);
        }
        if (filterSort === "name-asc") {
          return left.item.name.localeCompare(right.item.name);
        }
        if (filterSort === "name-desc") {
          return right.item.name.localeCompare(left.item.name);
        }
        if (filterSort === "last-run-desc") {
          return (right.item.lastSuccessfulRunAt || "").localeCompare(left.item.lastSuccessfulRunAt || "");
        }
        if (filterSort === "acceptance") {
          const rank = { stable: 0, observe: 1, unstable: 2 } satisfies Record<SourceManifestAcceptanceTier, number>;
          const leftRank = rank[left.item.acceptanceTier as SourceManifestAcceptanceTier] ?? 99;
          const rightRank = rank[right.item.acceptanceTier as SourceManifestAcceptanceTier] ?? 99;
          if (leftRank !== rightRank) {
            return leftRank - rightRank;
          }
          return left.item.name.localeCompare(right.item.name);
        }

        return right.item.updatedAt.localeCompare(left.item.updatedAt);
      })
      .map(({ item }) => item),
  };
}
