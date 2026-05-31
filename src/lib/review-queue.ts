import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";

import { z } from "zod";

import {
  manualReviewConfigSchema,
  manualReviewCaptureFieldSchema,
  reviewDecisionSchema,
  reviewQueueFilterSchema,
  reviewQueueStatusSchema,
} from "@/lib/monitoring";
import { prisma } from "@/lib/prisma";

type ReviewQueueStatus = z.infer<typeof reviewQueueStatusSchema>;
type ReviewQueueFilters = z.infer<typeof reviewQueueFilterSchema>;
type ReviewDecisionInput = z.infer<typeof reviewDecisionSchema>;
type ManualReviewConfig = z.infer<typeof manualReviewConfigSchema>;
type ReviewQueueFilterInput = {
  status?: string | null;
  sourceSlug?: string | null;
  targetDate?: string | null;
};

export type ReviewState = {
  decision?: string;
  startedAt?: string | null;
  reviewedAt?: string | null;
  reviewerNotes?: string;
  publishedUpdate?: {
    id: string;
    slug: string;
    title: string;
    summary: string;
    sourceUrl: string;
    publishedDate: string;
    isPublic: boolean;
  };
};

export type ReviewItemDetails = {
  sourceSlug: string;
  sourceName: string;
  targetDate: string;
  digestEnabled: boolean;
  summary: string;
  rationale: string;
  recommendedActions: string[];
  captureFields: Array<{
    key: string;
    label: string;
    required: boolean;
    helpText?: string;
  }>;
  unblockConditions: string[];
  seedUrls: string[];
  sourceRootUrl: string;
  sourceDescription: string | null;
  includeKeywords: string[];
  defaultLabel: string;
  reviewState: ReviewState;
};

type ReviewOnlyManifestEntry = {
  sourceSlug: string;
  sourceName: string;
  sourceRootUrl: string;
  sourceDescription: string | null;
  seedUrls: string[];
  includeKeywords: string[];
  manualReview: ManualReviewConfig;
};

type ReviewQueueItemRecord = {
  id: string;
  status: ReviewQueueStatus;
  priority: string;
  queueReason: string;
  summary: string;
  seedUrl: string | null;
  targetDate: string;
  createdAt: string | null;
  resolvedAt: string | null;
  sourceId: string;
  sourceSlug: string;
  sourceName: string;
  sourceRootUrl: string;
  details: ReviewItemDetails;
};

type ReviewQueuePageData = {
  filters: ReviewQueueFilters;
  items: ReviewQueueItemRecord[];
  stats: Record<ReviewQueueStatus, number>;
  sourceOptions: Array<{
    slug: string;
    name: string;
  }>;
};

let reviewOnlyManifestIndexPromise: Promise<Map<string, ReviewOnlyManifestEntry>> | null = null;

async function getReviewOnlySourceSlugs() {
  const manifestIndex = await loadReviewOnlyManifestIndex();
  return [...manifestIndex.keys()];
}

function dedupeStrings(values: Array<string | null | undefined>) {
  return [...new Set(values.map((value) => (value || "").trim()).filter(Boolean))];
}

function parseStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter(Boolean);
}

function parseJsonStringArray(value: string | null | undefined) {
  if (!value) {
    return [];
  }
  try {
    return parseStringArray(JSON.parse(value));
  } catch {
    return [];
  }
}

function parseJsonObject(value: string | null | undefined): Record<string, unknown> {
  if (!value) {
    return {};
  }

  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : {};
  } catch {
    return {};
  }
}

function readStringList(details: Record<string, unknown>, ...keys: string[]) {
  return dedupeStrings(keys.flatMap((key) => parseStringArray(details[key])));
}

function isoDateString(value: Date | string) {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10);
}

function isoDateTimeString(value: Date | string | null | undefined) {
  if (!value) {
    return null;
  }
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function fallbackManualReviewConfig(source: {
  slug: string;
  name: string;
  rootUrl: string;
}): ManualReviewConfig {
  const isFacebook = source.slug.includes("facebook");
  return {
    digestEnabled: false,
    summary: isFacebook
      ? "Facebook discovery remains unstable. Manually inspect the page and capture any relevant post for the target date."
      : "A login wall blocks unattended crawling. Manually inspect the source and capture any relevant post for the target date.",
    rationale: isFacebook
      ? "The public share URL is not stable enough for unattended anonymous extraction."
      : "The public profile page is blocked before content becomes visible in an unattended session.",
    recommendedActions: [
      "Open the source in a browser session with the necessary access.",
      "Check for any relevant update on the target date.",
      "Capture the title, original link, published date, and a short summary before approving publication.",
    ],
    captureFields: [
      { key: "title", label: "Title", required: true, helpText: "Use the visible post title or write a short descriptive title." },
      { key: "publishedDate", label: "Published date", required: true, helpText: "Use YYYY-MM-DD." },
      { key: "sourceUrl", label: "Original link", required: true, helpText: "Use the direct post URL if available." },
      { key: "summary", label: "Summary", required: true, helpText: "Write a short summary of what changed." },
    ],
    unblockConditions: [
      "A stable public feed or mirror becomes available.",
      "A browser-assisted hybrid ingestion flow becomes reliable enough for unattended extraction.",
    ],
  };
}

async function loadReviewOnlyManifestIndex() {
  if (!reviewOnlyManifestIndexPromise) {
    reviewOnlyManifestIndexPromise = (async () => {
      const manifestPath = path.join(process.cwd(), "data", "source-manifest.json");
      const payload = JSON.parse(await readFile(manifestPath, "utf-8"));
      const index = new Map<string, ReviewOnlyManifestEntry>();

      if (!Array.isArray(payload)) {
        return index;
      }

      for (const entry of payload) {
        if (!entry || typeof entry !== "object") {
          continue;
        }
        const slug = typeof entry.slug === "string" ? entry.slug.trim() : "";
        if (!slug) {
          continue;
        }
        if ((typeof entry.reviewMode === "string" ? entry.reviewMode.trim() : "") !== "review-only") {
          continue;
        }

        const fallback = fallbackManualReviewConfig({
          slug,
          name: typeof entry.name === "string" ? entry.name : slug,
          rootUrl: typeof entry.rootUrl === "string" ? entry.rootUrl : "",
        });
        const manualReviewCandidate = entry.manualReview && typeof entry.manualReview === "object"
          ? entry.manualReview
          : {};
        const parsedManualReview = manualReviewConfigSchema.safeParse({
          digestEnabled: Boolean((manualReviewCandidate as Record<string, unknown>).digestEnabled ?? fallback.digestEnabled),
          summary: (manualReviewCandidate as Record<string, unknown>).summary ?? fallback.summary,
          rationale: (manualReviewCandidate as Record<string, unknown>).rationale ?? fallback.rationale,
          recommendedActions: (manualReviewCandidate as Record<string, unknown>).recommendedActions ?? fallback.recommendedActions,
          captureFields: (manualReviewCandidate as Record<string, unknown>).captureFields ?? fallback.captureFields,
          unblockConditions: (manualReviewCandidate as Record<string, unknown>).unblockConditions ?? fallback.unblockConditions,
        });
        const manualReview = parsedManualReview.success ? parsedManualReview.data : fallback;

        index.set(slug, {
          sourceSlug: slug,
          sourceName: typeof entry.name === "string" ? entry.name : slug,
          sourceRootUrl: typeof entry.rootUrl === "string" ? entry.rootUrl : "",
          sourceDescription: typeof entry.description === "string" ? entry.description : null,
          seedUrls: parseStringArray(entry.seedUrls),
          includeKeywords: parseStringArray(entry.includeKeywords),
          manualReview,
        });
      }
      return index;
    })();
  }

  return reviewOnlyManifestIndexPromise;
}

async function getReviewOnlyManifestEntry(sourceSlug: string, source: {
  slug: string;
  name: string;
  rootUrl: string;
  description: string | null;
  includeKeywordsJson: string | null;
  seedUrlsJson: string | null;
}) {
  const index = await loadReviewOnlyManifestIndex();
  const existing = index.get(sourceSlug);
  if (existing) {
    return existing;
  }

  return {
    sourceSlug,
    sourceName: source.name,
    sourceRootUrl: source.rootUrl,
    sourceDescription: source.description,
    seedUrls: parseJsonStringArray(source.seedUrlsJson),
    includeKeywords: parseJsonStringArray(source.includeKeywordsJson),
    manualReview: fallbackManualReviewConfig({
      slug: source.slug,
      name: source.name,
      rootUrl: source.rootUrl,
    }),
  } satisfies ReviewOnlyManifestEntry;
}

function mergeReviewState(value: unknown): ReviewState {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }

  const state = value as Record<string, unknown>;
  const publishedUpdate = state.publishedUpdate && typeof state.publishedUpdate === "object" && !Array.isArray(state.publishedUpdate)
    ? {
      id: typeof (state.publishedUpdate as Record<string, unknown>).id === "string" ? String((state.publishedUpdate as Record<string, unknown>).id) : "",
      slug: typeof (state.publishedUpdate as Record<string, unknown>).slug === "string" ? String((state.publishedUpdate as Record<string, unknown>).slug) : "",
      title:
        typeof (state.publishedUpdate as Record<string, unknown>).title === "string"
          ? String((state.publishedUpdate as Record<string, unknown>).title)
          : "",
      summary:
        typeof (state.publishedUpdate as Record<string, unknown>).summary === "string"
          ? String((state.publishedUpdate as Record<string, unknown>).summary)
          : "",
      sourceUrl:
        typeof (state.publishedUpdate as Record<string, unknown>).sourceUrl === "string"
          ? String((state.publishedUpdate as Record<string, unknown>).sourceUrl)
          : "",
      publishedDate:
        typeof (state.publishedUpdate as Record<string, unknown>).publishedDate === "string"
          ? String((state.publishedUpdate as Record<string, unknown>).publishedDate)
          : "",
      isPublic: Boolean((state.publishedUpdate as Record<string, unknown>).isPublic),
    }
    : undefined;

  return {
    decision: typeof state.decision === "string" ? state.decision : undefined,
    startedAt: typeof state.startedAt === "string" ? state.startedAt : undefined,
    reviewedAt: typeof state.reviewedAt === "string" ? state.reviewedAt : undefined,
    reviewerNotes: typeof state.reviewerNotes === "string" ? state.reviewerNotes : undefined,
    publishedUpdate,
  };
}

export async function buildReviewItemDetails(reviewItem: {
  targetDate: Date;
  seedUrl: string | null;
  detailsJson: string | null;
  source: {
    slug: string;
    name: string;
    rootUrl: string;
    description: string | null;
    includeKeywordsJson: string | null;
    seedUrlsJson: string | null;
  };
}) {
  const manifestEntry = await getReviewOnlyManifestEntry(reviewItem.source.slug, reviewItem.source);
  const parsedDetails = parseJsonObject(reviewItem.detailsJson);
  const reviewState = mergeReviewState(parsedDetails.reviewState);

  return {
    sourceSlug: manifestEntry.sourceSlug,
    sourceName: manifestEntry.sourceName,
    targetDate: isoDateString(reviewItem.targetDate),
    digestEnabled: typeof parsedDetails.digest_enabled === "boolean"
      ? Boolean(parsedDetails.digest_enabled)
      : typeof parsedDetails.digestEnabled === "boolean"
        ? Boolean(parsedDetails.digestEnabled)
      : manifestEntry.manualReview.digestEnabled,
    summary:
      typeof parsedDetails.summary === "string" && parsedDetails.summary.trim()
        ? parsedDetails.summary.trim()
        : manifestEntry.manualReview.summary,
    rationale:
      typeof parsedDetails.rationale === "string" && parsedDetails.rationale.trim()
        ? parsedDetails.rationale.trim()
        : manifestEntry.manualReview.rationale,
    recommendedActions: dedupeStrings([
      ...readStringList(parsedDetails, "recommended_actions", "recommendedActions"),
      ...manifestEntry.manualReview.recommendedActions,
    ]),
    captureFields:
      Array.isArray(parsedDetails.capture_fields) && parsedDetails.capture_fields.length > 0
        ? parsedDetails.capture_fields
          .map((item) => manualReviewCaptureFieldSchema.safeParse(item))
          .filter((result) => result.success)
          .map((result) => result.data)
        : Array.isArray(parsedDetails.captureFields) && parsedDetails.captureFields.length > 0
          ? parsedDetails.captureFields
          .map((item) => manualReviewCaptureFieldSchema.safeParse(item))
          .filter((result) => result.success)
          .map((result) => result.data)
        : manifestEntry.manualReview.captureFields,
    unblockConditions: dedupeStrings([
      ...readStringList(parsedDetails, "unblock_conditions", "unblockConditions"),
      ...manifestEntry.manualReview.unblockConditions,
    ]),
    seedUrls: dedupeStrings([
      reviewItem.seedUrl,
      ...readStringList(parsedDetails, "seed_urls", "seedUrls"),
      ...manifestEntry.seedUrls,
      reviewItem.source.rootUrl,
    ]),
    sourceRootUrl: reviewItem.source.rootUrl,
    sourceDescription: reviewItem.source.description,
    includeKeywords: dedupeStrings([
      ...readStringList(parsedDetails, "include_keywords", "includeKeywords"),
      ...parseJsonStringArray(reviewItem.source.includeKeywordsJson),
      ...manifestEntry.includeKeywords,
    ]),
    defaultLabel:
      typeof parsedDetails.default_label === "string" && parsedDetails.default_label.trim()
        ? parsedDetails.default_label.trim()
        : typeof parsedDetails.defaultLabel === "string" && parsedDetails.defaultLabel.trim()
          ? parsedDetails.defaultLabel.trim()
        : "Manual Review",
    reviewState,
  } satisfies ReviewItemDetails;
}

function stableHash(value: string) {
  return createHash("sha256").update(value).digest("hex").slice(0, 16);
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

function buildSourceUpdateSlug(title: string, sourceUrlHash: string) {
  const prefix = slugify(title) || "manual-update";
  return `${prefix}-${sourceUrlHash}`.slice(0, 80);
}

function buildReviewItemDetailsJson(details: ReviewItemDetails) {
  return JSON.stringify({
    sourceSlug: details.sourceSlug,
    sourceName: details.sourceName,
    targetDate: details.targetDate,
    digestEnabled: details.digestEnabled,
    summary: details.summary,
    rationale: details.rationale,
    recommendedActions: details.recommendedActions,
    captureFields: details.captureFields,
    unblockConditions: details.unblockConditions,
    seedUrls: details.seedUrls,
    sourceRootUrl: details.sourceRootUrl,
    sourceDescription: details.sourceDescription,
    includeKeywords: details.includeKeywords,
    defaultLabel: details.defaultLabel,
    reviewState: details.reviewState,
  }, null, 2);
}

function buildSourceRunPayload(input: {
  sourceId: string;
  targetDate: Date;
  status: string;
  insertedCount: number;
  updatedCount: number;
  reviewItemId: string;
  decision: string;
  reviewerNotes?: string;
  updateId?: string;
}) {
  const now = new Date();
  return {
    sourceId: input.sourceId,
    targetDate: input.targetDate,
    adapterName: "manual-review",
    status: input.status,
    errorClass: null,
    automationLevel: "manual_review",
    attemptCount: 1,
    durationMs: 0,
    candidateCount: input.status === "success" ? 1 : 0,
    fetchedCount: input.status === "success" ? 1 : 0,
    normalizedCount: input.status === "success" ? 1 : 0,
    insertedCount: input.insertedCount,
    updatedCount: input.updatedCount,
    reviewItemCount: 0,
    notesJson: JSON.stringify({
      notes: [
        `Manual review decision: ${input.decision}.`,
        input.reviewerNotes ? `Reviewer notes: ${input.reviewerNotes}` : null,
      ].filter(Boolean),
      reviewItemId: input.reviewItemId,
    }),
    metadataJson: JSON.stringify({
      manualReview: true,
      decision: input.decision,
      reviewItemId: input.reviewItemId,
      updateId: input.updateId || null,
    }),
    startedAt: now,
    finishedAt: now,
    createdAt: now,
  };
}

export async function listReviewQueueItems(rawFilters: ReviewQueueFilterInput = {}): Promise<ReviewQueueItemRecord[]> {
  const filters = reviewQueueFilterSchema.parse(rawFilters);
  const reviewOnlySlugs = await getReviewOnlySourceSlugs();
  const where: {
    status?: ReviewQueueStatus;
    targetDate?: Date;
    source?: {
      slug: string | { in: string[] };
    };
  } = {};

  if (filters.status) {
    where.status = filters.status;
  }
  if (filters.targetDate) {
    where.targetDate = new Date(`${filters.targetDate}T00:00:00.000Z`);
  }
  where.source = filters.sourceSlug
    ? { slug: filters.sourceSlug }
    : { slug: { in: reviewOnlySlugs } };

  const items = await prisma.sourceReviewItem.findMany({
    where,
    include: {
      source: true,
    },
    orderBy: [
      { createdAt: "desc" },
    ],
  });

  const normalizedItems = await Promise.all(items.map(async (reviewItem) => {
    const details = await buildReviewItemDetails(reviewItem);
    return {
      id: reviewItem.id,
      status: reviewItem.status as ReviewQueueStatus,
      priority: reviewItem.priority,
      queueReason: reviewItem.queueReason,
      summary: reviewItem.summary,
      seedUrl: reviewItem.seedUrl,
      targetDate: isoDateString(reviewItem.targetDate),
      createdAt: isoDateTimeString(reviewItem.createdAt),
      resolvedAt: isoDateTimeString(reviewItem.resolvedAt),
      sourceId: reviewItem.sourceId,
      sourceSlug: reviewItem.source.slug,
      sourceName: reviewItem.source.name,
      sourceRootUrl: reviewItem.source.rootUrl,
      details,
    };
  }));

  return normalizedItems;
}

export async function getReviewQueuePageData(rawFilters: ReviewQueueFilterInput = {}): Promise<ReviewQueuePageData> {
  const filters = reviewQueueFilterSchema.parse(rawFilters);
  const [items, manifestIndex] = await Promise.all([
    listReviewQueueItems(filters),
    loadReviewOnlyManifestIndex(),
  ]);
  const reviewOnlySlugs = [...manifestIndex.keys()];
  const baseWhere = {
    source: {
      slug: {
        in: reviewOnlySlugs,
      },
    },
  } as const;
  const statusCounts = await Promise.all([
    prisma.sourceReviewItem.count({ where: { ...baseWhere, status: "open" } }),
    prisma.sourceReviewItem.count({ where: { ...baseWhere, status: "reviewing" } }),
    prisma.sourceReviewItem.count({ where: { ...baseWhere, status: "resolved" } }),
    prisma.sourceReviewItem.count({ where: { ...baseWhere, status: "dismissed" } }),
  ]);

  return {
    filters,
    items,
    stats: {
      open: statusCounts[0],
      reviewing: statusCounts[1],
      resolved: statusCounts[2],
      dismissed: statusCounts[3],
    },
    sourceOptions: [...manifestIndex.values()].map((entry) => ({
      slug: entry.sourceSlug,
      name: entry.sourceName,
    })),
  };
}

export async function applyReviewDecision(rawInput: ReviewDecisionInput) {
  const input = reviewDecisionSchema.parse(rawInput);

  return prisma.$transaction(async (tx) => {
    const reviewItem = await tx.sourceReviewItem.findUnique({
      where: { id: input.reviewItemId },
      include: { source: true },
    });

    if (!reviewItem) {
      throw new Error(`Review item not found: ${input.reviewItemId}`);
    }
    if (input.sourceId && input.sourceId !== reviewItem.sourceId) {
      throw new Error("Source mismatch for review item.");
    }
    if (input.sourceSlug && input.sourceSlug !== reviewItem.source.slug) {
      throw new Error("Source slug mismatch for review item.");
    }
    if (input.targetDate && input.targetDate !== isoDateString(reviewItem.targetDate)) {
      throw new Error("Target date mismatch for review item.");
    }

    const now = new Date();
    const details = await buildReviewItemDetails(reviewItem);

    if (input.decision === "start_review") {
      details.reviewState = {
        ...details.reviewState,
        decision: "start_review",
        startedAt: details.reviewState.startedAt || now.toISOString(),
        reviewerNotes: input.reviewerNotes || details.reviewState.reviewerNotes,
      };

      const updated = await tx.sourceReviewItem.update({
        where: { id: reviewItem.id },
        data: {
          status: "reviewing",
          resolvedAt: null,
          detailsJson: buildReviewItemDetailsJson(details),
        },
      });

      return {
        ok: true,
        action: input.decision,
        reviewItemId: updated.id,
        status: updated.status,
      };
    }

    if (input.decision === "no_update") {
      details.reviewState = {
        ...details.reviewState,
        decision: "no_update",
        reviewedAt: now.toISOString(),
        reviewerNotes: input.reviewerNotes || "",
      };

      await tx.sourceReviewItem.update({
        where: { id: reviewItem.id },
        data: {
          status: "resolved",
          resolvedAt: now,
          detailsJson: buildReviewItemDetailsJson(details),
        },
      });

      await tx.sourceRun.create({
        data: buildSourceRunPayload({
          sourceId: reviewItem.sourceId,
          targetDate: reviewItem.targetDate,
          status: "empty",
          insertedCount: 0,
          updatedCount: 0,
          reviewItemId: reviewItem.id,
          decision: input.decision,
          reviewerNotes: input.reviewerNotes || "",
        }),
      });

      return {
        ok: true,
        action: input.decision,
        reviewItemId: reviewItem.id,
        status: "resolved",
      };
    }

    if (input.decision === "dismiss") {
      details.reviewState = {
        ...details.reviewState,
        decision: "dismiss",
        reviewedAt: now.toISOString(),
        reviewerNotes: input.reviewerNotes || "",
      };

      await tx.sourceReviewItem.update({
        where: { id: reviewItem.id },
        data: {
          status: "dismissed",
          resolvedAt: now,
          detailsJson: buildReviewItemDetailsJson(details),
        },
      });

      await tx.sourceRun.create({
        data: buildSourceRunPayload({
          sourceId: reviewItem.sourceId,
          targetDate: reviewItem.targetDate,
          status: "skipped",
          insertedCount: 0,
          updatedCount: 0,
          reviewItemId: reviewItem.id,
          decision: input.decision,
          reviewerNotes: input.reviewerNotes || "",
        }),
      });

      return {
        ok: true,
        action: input.decision,
        reviewItemId: reviewItem.id,
        status: "dismissed",
      };
    }

    const publishedDate = new Date(`${input.publishedDate}T00:00:00.000Z`);
    const sourceUrlHash = stableHash(input.sourceUrl!);
    const slug = buildSourceUpdateSlug(input.title!, sourceUrlHash);
    const existingUpdate = await tx.sourceUpdate.findFirst({
      where: {
        sourceId: reviewItem.sourceId,
        sourceUrlHash,
        targetDate: reviewItem.targetDate,
      },
    });

    const sourceUpdate = existingUpdate
      ? await tx.sourceUpdate.update({
        where: { id: existingUpdate.id },
        data: {
          slug,
          title: input.title!,
          sourceUrl: input.sourceUrl!,
          publishedDate,
          updatedDate: publishedDate,
          summary: input.summary!,
          bodyText: input.bodyText || null,
          label: input.label || details.defaultLabel,
          matchedKeywordsJson: JSON.stringify(details.includeKeywords),
          isPublic: false,
        },
      })
      : await tx.sourceUpdate.create({
        data: {
          sourceId: reviewItem.sourceId,
          slug,
          title: input.title!,
          sourceUrl: input.sourceUrl!,
          sourceUrlHash,
          targetDate: reviewItem.targetDate,
          publishedDate,
          updatedDate: publishedDate,
          summary: input.summary!,
          bodyText: input.bodyText || null,
          label: input.label || details.defaultLabel,
          matchedKeywordsJson: JSON.stringify(details.includeKeywords),
          isPublic: false,
        },
      });

    details.reviewState = {
      ...details.reviewState,
      decision: "approve_publish",
      reviewedAt: now.toISOString(),
      reviewerNotes: input.reviewerNotes || "",
      publishedUpdate: {
        id: sourceUpdate.id,
        slug: sourceUpdate.slug,
        title: sourceUpdate.title,
        summary: sourceUpdate.summary || "",
        sourceUrl: sourceUpdate.sourceUrl,
        publishedDate: isoDateString(sourceUpdate.publishedDate || reviewItem.targetDate),
        isPublic: sourceUpdate.isPublic,
      },
    };

    await tx.sourceReviewItem.update({
      where: { id: reviewItem.id },
      data: {
        status: "resolved",
        resolvedAt: now,
        detailsJson: buildReviewItemDetailsJson(details),
      },
    });

    await tx.sourceRun.create({
      data: buildSourceRunPayload({
        sourceId: reviewItem.sourceId,
        targetDate: reviewItem.targetDate,
        status: "success",
        insertedCount: existingUpdate ? 0 : 1,
        updatedCount: existingUpdate ? 1 : 0,
        reviewItemId: reviewItem.id,
        decision: input.decision,
        reviewerNotes: input.reviewerNotes || "",
        updateId: sourceUpdate.id,
      }),
    });

    return {
      ok: true,
      action: input.decision,
      reviewItemId: reviewItem.id,
      status: "resolved",
      sourceUpdateId: sourceUpdate.id,
    };
  });
}

export async function getReviewQueueItemById(reviewItemId: string) {
  const items = await listReviewQueueItems({});
  return items.find((item) => item.id === reviewItemId) || null;
}

export type {
  ReviewDecisionInput,
  ReviewQueueFilterInput,
  ReviewQueueFilters,
  ReviewQueueItemRecord,
  ReviewQueuePageData,
  ReviewQueueStatus,
};
