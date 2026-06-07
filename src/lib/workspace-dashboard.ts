import { prisma } from "@/lib/prisma";

export type WorkspaceDashboardData = {
  stats: Array<{
    label: string;
    value: string;
    description: string;
  }>;
  reviewStatus: Array<{
    label: string;
    value: number;
  }>;
  recentReviewItems: Array<{
    id: string;
    summary: string;
    status: string;
    priority: string;
    sourceName: string;
    targetDate: string;
  }>;
  inboxSummary: Array<{
    key: "source-requests" | "feedback" | "review-queue";
    label: string;
    value: number;
  }>;
  recentRuns: Array<{
    id: string;
    sourceSlug: string;
    sourceName: string;
    status: string;
    targetDate: string;
    finishedAt: string;
    updatedCount: number;
    reviewItemCount: number;
  }>;
  attentionSources: Array<{
    sourceSlug: string;
    sourceName: string;
    latestStatus: string;
    latestFinishedAt: string;
    openReviewCount: number;
    reviewingCount: number;
  }>;
  criticalRuns: Array<{
    id: string;
    sourceSlug: string;
    sourceName: string;
    status: string;
    targetDate: string;
    finishedAt: string;
    updatedCount: number;
    reviewItemCount: number;
  }>;
  reviewBacklogBySource: Array<{
    sourceSlug: string;
    sourceName: string;
    openCount: number;
    reviewingCount: number;
    latestTargetDate: string;
    latestSummary: string;
  }>;
  recentSourceRequests: Array<{
    id: string;
    siteName: string;
    siteUrl: string;
    status: string;
    createdAt: string;
  }>;
  recentFeedbackItems: Array<{
    id: string;
    type: string;
    message: string;
    status: string;
    createdAt: string;
  }>;
};

function formatNumber(value: number) {
  return new Intl.NumberFormat("en-US").format(value);
}

function isoDateString(value: Date | string) {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10);
}

export async function getWorkspaceDashboardData(): Promise<WorkspaceDashboardData> {
  const [
    trackedSourceCount,
    publicSourceCount,
    activeSubscriberCount,
    publicUpdateCount,
    openReviewCount,
    reviewingCount,
    sourceRequestCount,
    feedbackCount,
    recentReviewItems,
    recentRuns,
    problemRuns,
    openReviewGroups,
    reviewingGroups,
    backlogItems,
    recentSourceRequests,
    recentFeedbackItems,
  ] = await Promise.all([
    prisma.trackedSource.count(),
    prisma.trackedSource.count({ where: { isActive: true, isPublic: true } }),
    prisma.emailSubscriber.count({ where: { status: "active" } }),
    prisma.sourceUpdate.count({ where: { isPublic: true } }),
    prisma.sourceReviewItem.count({ where: { status: "open" } }),
    prisma.sourceReviewItem.count({ where: { status: "reviewing" } }),
    prisma.sourceSubmission.count({ where: { status: "new" } }),
    prisma.feedbackSubmission.count({ where: { status: "new" } }),
    prisma.sourceReviewItem.findMany({
      orderBy: [{ createdAt: "desc" }],
      take: 5,
      include: {
        source: {
          select: {
            slug: true,
            name: true,
          },
        },
      },
    }),
    prisma.sourceRun.findMany({
      orderBy: [{ finishedAt: "desc" }],
      take: 6,
      select: {
        id: true,
        status: true,
        targetDate: true,
        finishedAt: true,
        updatedCount: true,
        reviewItemCount: true,
        source: {
          select: {
            slug: true,
            name: true,
          },
        },
      },
    }),
    prisma.sourceRun.findMany({
      where: {
        status: {
          in: ["review_required", "failed", "timeout", "unsupported"],
        },
      },
      orderBy: [{ finishedAt: "desc" }],
      take: 24,
      select: {
        id: true,
        status: true,
        targetDate: true,
        finishedAt: true,
        updatedCount: true,
        reviewItemCount: true,
        sourceId: true,
        source: {
          select: {
            slug: true,
            name: true,
          },
        },
      },
    }),
    prisma.sourceReviewItem.groupBy({
      by: ["sourceId"],
      where: {
        status: "open",
      },
      _count: {
        _all: true,
      },
    }),
    prisma.sourceReviewItem.groupBy({
      by: ["sourceId"],
      where: {
        status: "reviewing",
      },
      _count: {
        _all: true,
      },
    }),
    prisma.sourceReviewItem.findMany({
      where: {
        status: {
          in: ["open", "reviewing"],
        },
      },
      orderBy: [{ createdAt: "desc" }],
      take: 40,
      include: {
        source: {
          select: {
            slug: true,
            name: true,
          },
        },
      },
    }),
    prisma.sourceSubmission.findMany({
      orderBy: [{ createdAt: "desc" }],
      take: 5,
      select: {
        id: true,
        siteName: true,
        siteUrl: true,
        status: true,
        createdAt: true,
      },
    }),
    prisma.feedbackSubmission.findMany({
      orderBy: [{ createdAt: "desc" }],
      take: 5,
      select: {
        id: true,
        type: true,
        message: true,
        status: true,
        createdAt: true,
      },
    }),
  ]);

  const openReviewCountBySource = new Map(openReviewGroups.map((item) => [item.sourceId, item._count._all]));
  const reviewingCountBySource = new Map(reviewingGroups.map((item) => [item.sourceId, item._count._all]));
  const attentionBySource = new Map<
    string,
    {
      sourceSlug: string;
      sourceName: string;
      latestStatus: string;
      latestFinishedAt: string;
      openReviewCount: number;
      reviewingCount: number;
    }
  >();

  for (const run of problemRuns) {
    if (attentionBySource.has(run.sourceId)) {
      continue;
    }

    attentionBySource.set(run.sourceId, {
      sourceSlug: run.source.slug,
      sourceName: run.source.name,
      latestStatus: run.status,
      latestFinishedAt: run.finishedAt.toISOString(),
      openReviewCount: openReviewCountBySource.get(run.sourceId) || 0,
      reviewingCount: reviewingCountBySource.get(run.sourceId) || 0,
    });
  }

  for (const item of recentReviewItems) {
    if (attentionBySource.size >= 6 || attentionBySource.has(item.sourceId)) {
      continue;
    }

    const openCount = openReviewCountBySource.get(item.sourceId) || 0;
    const reviewingCountForSource = reviewingCountBySource.get(item.sourceId) || 0;
    if (!openCount && !reviewingCountForSource) {
      continue;
    }

    attentionBySource.set(item.sourceId, {
      sourceSlug: item.source.slug,
      sourceName: item.source.name,
      latestStatus: item.status,
      latestFinishedAt: item.createdAt.toISOString(),
      openReviewCount: openCount,
      reviewingCount: reviewingCountForSource,
    });
  }

  const backlogBySource = new Map<
    string,
    {
      sourceSlug: string;
      sourceName: string;
      openCount: number;
      reviewingCount: number;
      latestTargetDate: string;
      latestSummary: string;
    }
  >();

  for (const item of backlogItems) {
    const existing = backlogBySource.get(item.sourceId);
    if (existing) {
      if (item.status === "open") {
        existing.openCount += 1;
      } else if (item.status === "reviewing") {
        existing.reviewingCount += 1;
      }
      continue;
    }

    backlogBySource.set(item.sourceId, {
      sourceSlug: item.source.slug,
      sourceName: item.source.name,
      openCount: item.status === "open" ? 1 : 0,
      reviewingCount: item.status === "reviewing" ? 1 : 0,
      latestTargetDate: isoDateString(item.targetDate),
      latestSummary: item.summary,
    });
  }

  return {
    stats: [
      {
        label: "Tracked sources",
        value: formatNumber(trackedSourceCount),
        description: `${formatNumber(publicSourceCount)} are currently active and public.`,
      },
      {
        label: "Active subscribers",
        value: formatNumber(activeSubscriberCount),
        description: "Confirmed recipients receiving combined monitoring digests.",
      },
      {
        label: "Public updates",
        value: formatNumber(publicUpdateCount),
        description: "Verified updates available on the public archive and source pages.",
      },
      {
        label: "Review queue",
        value: formatNumber(openReviewCount + reviewingCount),
        description: `${formatNumber(openReviewCount)} open and ${formatNumber(reviewingCount)} in progress.`,
      },
    ],
    reviewStatus: [
      { label: "Open", value: openReviewCount },
      { label: "Reviewing", value: reviewingCount },
    ],
    recentReviewItems: recentReviewItems.map((item) => ({
      id: item.id,
      summary: item.summary,
      status: item.status,
      priority: item.priority,
      sourceName: item.source.name,
      targetDate: isoDateString(item.targetDate),
    })),
    inboxSummary: [
      { key: "source-requests", label: "New source requests", value: sourceRequestCount },
      { key: "feedback", label: "New feedback items", value: feedbackCount },
      { key: "review-queue", label: "Review queue items", value: openReviewCount + reviewingCount },
    ],
    recentRuns: recentRuns.map((run) => ({
      id: run.id,
      sourceSlug: run.source.slug,
      sourceName: run.source.name,
      status: run.status,
      targetDate: isoDateString(run.targetDate),
      finishedAt: isoDateString(run.finishedAt),
      updatedCount: run.updatedCount,
      reviewItemCount: run.reviewItemCount,
    })),
    attentionSources: Array.from(attentionBySource.values()).slice(0, 6),
    criticalRuns: problemRuns.slice(0, 6).map((run) => ({
      id: run.id,
      sourceSlug: run.source.slug,
      sourceName: run.source.name,
      status: run.status,
      targetDate: isoDateString(run.targetDate),
      finishedAt: isoDateString(run.finishedAt),
      updatedCount: run.updatedCount,
      reviewItemCount: run.reviewItemCount,
    })),
    reviewBacklogBySource: Array.from(backlogBySource.values()).slice(0, 6),
    recentSourceRequests: recentSourceRequests.map((item) => ({
      id: item.id,
      siteName: item.siteName,
      siteUrl: item.siteUrl,
      status: item.status,
      createdAt: isoDateString(item.createdAt),
    })),
    recentFeedbackItems: recentFeedbackItems.map((item) => ({
      id: item.id,
      type: item.type,
      message: item.message,
      status: item.status,
      createdAt: isoDateString(item.createdAt),
    })),
  };
}
