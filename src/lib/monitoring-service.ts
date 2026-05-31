import { readFile } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/prisma";
import {
  createSecureToken,
  feedbackSubmissionSchema,
  feedbackReviewSchema,
  manageLookupSchema,
  manageSubscriptionSchema,
  normalizeEmail,
  sourceSubmissionSchema,
  sourceSubmissionReviewSchema,
  trackedSourceUpdateSchema,
  trackedSourceFromSubmissionSchema,
  subscribeSchema,
  unsubscribeSchema,
} from "@/lib/monitoring";
import { buildReviewItemDetails } from "@/lib/review-queue";
import { loadSourceManifest } from "@/lib/source-manifest";

const CONFIRM_TOKEN_HOURS = 48;
const UNSUBSCRIBE_TOKEN_DAYS = 30;
const MANAGE_TOKEN_DAYS = 30;

type JsonList = string[] | null;
type SourceTier = "official" | "professional" | "vendor" | "competitor" | "social";
type ReviewMode = "automatic" | "hybrid" | "review-only";
type SourceCtaMode = "subscribe" | "coming-soon" | "request-review";

interface PublicTrackedSourceCounts {
  subscriptions: number;
  updates: number;
}

interface PublicTrackedSourceRecord {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  organizationName: string | null;
  rootUrl: string;
  category: string;
  timezone: string;
  adapterType: string;
  sourceType: string;
  automationMode: string;
  trustTier: string;
  includeKeywordsJson: string | null;
  seedUrlsJson: string | null;
  updatedAt: Date;
  _count: PublicTrackedSourceCounts;
}

interface SourceRegistryMeta {
  reviewMode: ReviewMode;
  reviewModeLabel: string;
  isReviewOnly: boolean;
}

type AcceptanceTier = "stable" | "observe" | "unstable";

interface AcceptanceState {
  acceptanceTier: AcceptanceTier;
  acceptanceLabel: string;
  acceptanceDescription: string;
}

interface SourcePublicState {
  reviewMode: ReviewMode;
  reviewModeLabel: string;
  isReviewOnly: boolean;
  isLive: boolean;
  isSubscribable: boolean;
  publicUpdateCount: number;
  readinessLabel: string;
  readinessDescription: string;
  ctaMode: SourceCtaMode;
  acceptanceTier: AcceptanceTier;
  acceptanceLabel: string;
  acceptanceDescription: string;
}

let sourceRegistryIndexPromise: Promise<Map<string, SourceRegistryMeta>> | null = null;

const STABLE_ACCEPTANCE_SLUGS = new Set([
  "ccs-co-com",
  "lom-agc-my",
  "masb-org-my",
]);

const OBSERVE_ACCEPTANCE_SLUGS = new Set([
  "anc-group-youtube",
  "customs-gov-my",
  "hasil-en",
  "kpmg-my",
  "mia-org-my",
  "mysst-customs-gov-my",
  "sql-accounting-changelog",
  "yyc-advisors",
]);

const UNSTABLE_ACCEPTANCE_SLUGS = new Set([
  "kwsp-gov-my",
  "landco-my",
  "perkeso-gov-my",
  "mida-gov-my",
  "ssm-com-my",
  "deloitte-taxathand",
]);

function acceptanceStateFor(slug: string, reviewMode: ReviewMode): AcceptanceState {
  if (reviewMode === "review-only") {
    return {
      acceptanceTier: "unstable",
      acceptanceLabel: "Manual review only",
      acceptanceDescription: "This source is intentionally excluded from local acceptance because delivery still depends on manual review.",
    };
  }

  if (STABLE_ACCEPTANCE_SLUGS.has(slug)) {
    return {
      acceptanceTier: "stable",
      acceptanceLabel: "Stable in local acceptance",
      acceptanceDescription: "Recent source runs are consistent enough to include this source in the local acceptance scope.",
    };
  }

  if (OBSERVE_ACCEPTANCE_SLUGS.has(slug)) {
    return {
      acceptanceTier: "observe",
      acceptanceLabel: "Observed, verify closely",
      acceptanceDescription: "This source is usable, but it still needs closer regression checks during local acceptance.",
    };
  }

  if (UNSTABLE_ACCEPTANCE_SLUGS.has(slug)) {
    return {
      acceptanceTier: "unstable",
      acceptanceLabel: "Automation under review",
      acceptanceDescription: "Recent runs still mix empty, review-required, or failure states, so this source is outside the stable local acceptance scope.",
    };
  }

  return {
    acceptanceTier: "observe",
    acceptanceLabel: "Observed, verify closely",
    acceptanceDescription: "This source has not been explicitly classified yet, so keep it in the observed bucket during local acceptance.",
  };
}

function parseJsonList(value: string | null | undefined): JsonList {
  if (!value) {
    return null;
  }

  try {
    const parsed = JSON.parse(value);
    if (!Array.isArray(parsed)) {
      return null;
    }
    return parsed
      .map((item) => (typeof item === "string" ? item.trim() : ""))
      .filter(Boolean);
  } catch {
    return null;
  }
}

function parseJsonValue(value: string | null | undefined): unknown {
  if (!value) {
    return null;
  }

  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function uniqueList(values: Array<string | null | undefined>): string[] {
  return [...new Set(values.map((value) => (value || "").trim()).filter(Boolean))];
}

function jsonArrayOrNull(values: string[]) {
  return values.length ? JSON.stringify(values) : null;
}

function titleCase(value: string | null | undefined): string {
  return (value || "")
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => part[0]?.toUpperCase() + part.slice(1))
    .join(" ");
}

function sourceTierFor(sourceType: string): SourceTier {
  if (sourceType.startsWith("official-")) {
    return "official";
  }
  if (sourceType === "professional-body") {
    return "professional";
  }
  if (sourceType === "software-vendor") {
    return "vendor";
  }
  if (sourceType === "competitor-firm") {
    return "competitor";
  }
  if (sourceType === "social-channel" || sourceType === "video-channel") {
    return "social";
  }
  return "vendor";
}

function sourceTierLabel(tier: SourceTier): string {
  switch (tier) {
    case "official":
      return "Official / legislation";
    case "professional":
      return "Professional bodies";
    case "vendor":
      return "Vendor / software";
    case "competitor":
      return "Competitor / commentary";
    case "social":
      return "Social / video";
  }
}

function sourceTypeLabel(sourceType: string): string {
  switch (sourceType) {
    case "official-website":
      return "Official website";
    case "official-legislation":
      return "Legislation portal";
    case "official-portal":
      return "Official portal";
    case "professional-body":
      return "Professional body";
    case "software-vendor":
      return "Software vendor";
    case "competitor-firm":
      return "Competitor commentary";
    case "social-channel":
      return "Social channel";
    case "video-channel":
      return "Video channel";
    default:
      return titleCase(sourceType) || "Public source";
  }
}

function trustLabel(trustTier: string): string {
  switch (trustTier) {
    case "official":
      return "Official source";
    case "professional":
      return "Professional body";
    case "vendor":
      return "Vendor source";
    case "vendor-social":
      return "Vendor social channel";
    case "competitor":
      return "Competitor commentary";
    case "social":
      return "Social channel";
    default:
      return titleCase(trustTier) || "Public source";
  }
}

function normalizeReviewMode(value: string | null | undefined): ReviewMode {
  const normalized = (value || "").trim().toLowerCase();
  if (normalized === "review-only") {
    return "review-only";
  }
  if (normalized === "hybrid") {
    return "hybrid";
  }
  return "automatic";
}

function reviewModeLabel(reviewMode: ReviewMode): string {
  switch (reviewMode) {
    case "automatic":
      return "Automatic monitoring";
    case "hybrid":
      return "Hybrid monitoring";
    case "review-only":
      return "Manual review only";
  }
}

async function getSourceRegistryIndex() {
  if (!sourceRegistryIndexPromise) {
    sourceRegistryIndexPromise = (async () => {
      const registryPath = path.join(process.cwd(), "data", "source-manifest.json");
      const index = new Map<string, SourceRegistryMeta>();

      try {
        const payload = JSON.parse(await readFile(registryPath, "utf-8"));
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

          const reviewMode = normalizeReviewMode(
            typeof entry.reviewMode === "string" ? entry.reviewMode : undefined,
          );
          index.set(slug, {
            reviewMode,
            reviewModeLabel: reviewModeLabel(reviewMode),
            isReviewOnly: reviewMode === "review-only",
          });
        }
      } catch {
        return index;
      }

      return index;
    })();
  }

  return sourceRegistryIndexPromise;
}

async function getSourceRegistryMeta(slug: string): Promise<SourceRegistryMeta> {
  const index = await getSourceRegistryIndex();
  return index.get(slug) || {
    reviewMode: "automatic",
    reviewModeLabel: reviewModeLabel("automatic"),
    isReviewOnly: false,
  };
}

function derivePublicState(
  slug: string,
  publicUpdateCount: number,
  registryMeta: SourceRegistryMeta,
): SourcePublicState {
  const acceptanceState = acceptanceStateFor(slug, registryMeta.reviewMode);
  const isLive = publicUpdateCount > 0 && !registryMeta.isReviewOnly;
  const isSubscribable = isLive;

  if (registryMeta.isReviewOnly) {
    return {
      ...registryMeta,
      isLive: false,
      isSubscribable: false,
      publicUpdateCount: 0,
      readinessLabel: "Manual review only",
      readinessDescription:
        "This source is already in the monitoring workflow, but current delivery still depends on manual review. It is visible for source planning and trust review, not for automatic digest subscription.",
      ctaMode: "request-review",
      ...acceptanceState,
    };
  }

  if (isLive) {
    return {
      ...registryMeta,
      isLive,
      isSubscribable,
      publicUpdateCount,
      readinessLabel: "Live for subscription",
      readinessDescription:
        "This source already has public updates available and can be included in a subscriber digest today.",
      ctaMode: "subscribe",
      ...acceptanceState,
    };
  }

  if (acceptanceState.acceptanceTier === "stable") {
    return {
      ...registryMeta,
      isLive: false,
      isSubscribable: false,
      publicUpdateCount,
      readinessLabel: "Monitored, waiting on first public update",
      readinessDescription:
        "This source is in the monitored workflow and currently looks stable in local acceptance, but it has not produced a publishable public update yet.",
      ctaMode: "coming-soon",
      ...acceptanceState,
    };
  }

  if (acceptanceState.acceptanceTier === "observe") {
    return {
      ...registryMeta,
      isLive: false,
      isSubscribable: false,
      publicUpdateCount,
      readinessLabel: "Observed, verify closely",
      readinessDescription:
        "This source remains visible in the catalog, but it still needs closer regression checks before it can be treated as stable in local acceptance.",
      ctaMode: "coming-soon",
      ...acceptanceState,
    };
  }

  return {
    ...registryMeta,
    isLive: false,
    isSubscribable: false,
    publicUpdateCount,
    readinessLabel: "Automation under review",
    readinessDescription:
      "This source is already in the monitoring workflow, but recent runs are still inconsistent enough that it stays outside the stable local acceptance scope.",
    ctaMode: "coming-soon",
    ...acceptanceState,
  };
}

function mapPublicTrackedSource(source: PublicTrackedSourceRecord, registryMeta: SourceRegistryMeta) {
  const subscriberCount = source._count.subscriptions;
  const sourceTier = sourceTierFor(source.sourceType);
  const publicState = derivePublicState(source.slug, source._count.updates, registryMeta);

  return {
    id: source.id,
    slug: source.slug,
    name: source.name,
    description: source.description,
    organizationName: source.organizationName,
    rootUrl: source.rootUrl,
    category: source.category,
    timezone: source.timezone,
    adapterType: source.adapterType,
    sourceType: source.sourceType,
    sourceTypeLabel: sourceTypeLabel(source.sourceType),
    sourceTier,
    sourceTierLabel: sourceTierLabel(sourceTier),
    automationMode: source.automationMode,
    trustTier: source.trustTier,
    trustLabel: trustLabel(source.trustTier),
    includeKeywords: parseJsonList(source.includeKeywordsJson) || [],
    seedUrls: parseJsonList(source.seedUrlsJson) || [],
    updatedAt: source.updatedAt,
    reviewMode: publicState.reviewMode,
    reviewModeLabel: publicState.reviewModeLabel,
    subscriberCount,
    publicUpdateCount: publicState.publicUpdateCount,
    isLive: publicState.isLive,
    isSubscribable: publicState.isSubscribable,
    readinessLabel: publicState.readinessLabel,
    readinessDescription: publicState.readinessDescription,
    ctaMode: publicState.ctaMode,
    acceptanceTier: publicState.acceptanceTier,
    acceptanceLabel: publicState.acceptanceLabel,
    acceptanceDescription: publicState.acceptanceDescription,
  };
}

function buildSourceCoverage(source: {
  includeKeywordsJson?: string | null;
  adapterType?: string;
  sourceType?: string;
}) {
  const keywords = parseJsonList(source.includeKeywordsJson);
  if (keywords?.length) {
    return keywords.slice(0, 6);
  }

  return uniqueList([
    source.adapterType === "rss" ? "Feed updates" : null,
    source.sourceType === "social-channel" ? "Social posts" : null,
    source.sourceType === "video-channel" ? "Video uploads" : null,
    "Keyword-matched public updates",
    "Prior-day changes only",
  ]);
}

function sourceAudience(source: { category: string; sourceType?: string | null }) {
  const base = source.category === "tax"
    ? ["Tax operations", "Compliance teams"]
    : source.category === "government"
      ? ["Policy monitoring", "Regional teams"]
      : source.category === "regulatory"
        ? ["Compliance teams", "Monitoring ops"]
        : ["Research teams", "Monitoring workflows"];

  if (source.sourceType === "software-vendor") {
    base.unshift("Implementation teams");
  }
  if (source.sourceType === "social-channel" || source.sourceType === "video-channel") {
    base.push("Comms monitoring");
  }
  return [...new Set(base)];
}

function sourceDigestHighlights(source: {
  includeKeywordsJson?: string | null;
  automationMode?: string | null;
  trustTier?: string | null;
}) {
  const keywords = parseJsonList(source.includeKeywordsJson);
  return uniqueList([
    source.trustTier ? `${source.trustTier[0].toUpperCase()}${source.trustTier.slice(1)}-tier source` : null,
    keywords?.length ? `Keyword filtered (${Math.min(keywords.length, 6)} tracked terms)` : "Keyword filtered",
    source.automationMode === "social" ? "Nonstandard source automation" : null,
    "Prior-day changes only",
    "Grouped by source and label",
  ]);
}

function sourceSummary(source: {
  description: string | null;
  organizationName: string | null;
  name: string;
  sourceType: string;
  includeKeywordsJson?: string | null;
}) {
  if (source.description?.trim()) {
    return source.description.trim();
  }

  const keywords = parseJsonList(source.includeKeywordsJson);
  const keywordSnippet = keywords?.slice(0, 4).join(", ");
  const owner = source.organizationName || source.name;

  if (keywordSnippet) {
    return `Track prior-day public updates from ${owner}, with keyword matching around ${keywordSnippet}.`;
  }

  return `Track prior-day public updates from ${owner} with one daily digest-ready source profile.`;
}

async function filterSubscriptionEligibleSources<T extends { slug: string }>(sources: T[]) {
  const registry = await getSourceRegistryIndex();
  return sources.filter((source) => !(registry.get(source.slug)?.isReviewOnly));
}

export async function listPublicTrackedSources() {
  const sources = await prisma.trackedSource.findMany({
    where: {
      isActive: true,
      isPublic: true,
    },
    orderBy: [
      { category: "asc" },
      { name: "asc" },
    ],
    select: {
      id: true,
      slug: true,
      name: true,
      description: true,
      organizationName: true,
      rootUrl: true,
      category: true,
      timezone: true,
      adapterType: true,
      sourceType: true,
      automationMode: true,
      trustTier: true,
      includeKeywordsJson: true,
      seedUrlsJson: true,
      updatedAt: true,
      _count: {
        select: {
          subscriptions: {
            where: { status: "active" },
          },
          updates: {
            where: { isPublic: true },
          },
        },
      },
    },
  });

  return Promise.all(
    sources.map(async (source) => mapPublicTrackedSource(source, await getSourceRegistryMeta(source.slug))),
  );
}

export async function getPublicTrackedSourceBySlug(slug: string) {
  const source = await prisma.trackedSource.findFirst({
    where: {
      slug,
      isActive: true,
      isPublic: true,
    },
    select: {
      id: true,
      slug: true,
      name: true,
      description: true,
      organizationName: true,
      rootUrl: true,
      category: true,
      timezone: true,
      adapterType: true,
      sourceType: true,
      automationMode: true,
      trustTier: true,
      includeKeywordsJson: true,
      seedUrlsJson: true,
      updatedAt: true,
      _count: {
        select: {
          subscriptions: {
            where: { status: "active" },
          },
          updates: {
            where: { isPublic: true },
          },
        },
      },
    },
  });

  return source ? mapPublicTrackedSource(source, await getSourceRegistryMeta(source.slug)) : null;
}

export async function createPendingSubscription(input: unknown) {
  const parsed = subscribeSchema.parse(input);
  const email = normalizeEmail(parsed.email);
  const existingSubscriber = await prisma.emailSubscriber.findUnique({
    where: { email },
    select: {
      id: true,
      email: true,
      status: true,
      locale: true,
      timezone: true,
      preferredSendHour: true,
      preferredSendMinute: true,
      createdAt: true,
      updatedAt: true,
      activatedAt: true,
      bouncedAt: true,
    },
  });

  const sources = await prisma.trackedSource.findMany({
    where: {
      id: { in: parsed.sourceIds },
      isActive: true,
      isPublic: true,
      updates: {
        some: { isPublic: true },
      },
    },
    select: {
      id: true,
      slug: true,
      name: true,
    },
  });
  const eligibleSources = await filterSubscriptionEligibleSources(sources);

  if (!eligibleSources.length) {
    throw new Error("No live sources were selected.");
  }

  const subscriber = await prisma.emailSubscriber.upsert({
    where: { email },
    update: {
      status: existingSubscriber?.status === "active" ? "active" : "pending",
      timezone: parsed.timezone,
      preferredSendHour: parsed.preferredSendHour,
      preferredSendMinute: parsed.preferredSendMinute,
    },
    create: {
      email,
      status: "pending",
      locale: "en",
      timezone: parsed.timezone,
      preferredSendHour: parsed.preferredSendHour,
      preferredSendMinute: parsed.preferredSendMinute,
    },
  });

  const existingSubscriptions = await prisma.subscriberSourceSubscription.findMany({
    where: { subscriberId: subscriber.id },
    select: {
      id: true,
      sourceId: true,
      status: true,
      confirmedAt: true,
    },
  });
  const existingBySourceId = new Map(
    existingSubscriptions.map((subscription) => [subscription.sourceId, subscription]),
  );

  const subscriptions = await Promise.all(
    eligibleSources.map((source) =>
      prisma.subscriberSourceSubscription.upsert({
        where: {
          subscriberId_sourceId: {
            subscriberId: subscriber.id,
            sourceId: source.id,
          },
        },
        update: {
          status: existingBySourceId.get(source.id)?.status === "active" ? "active" : "pending",
          confirmedAt:
            existingBySourceId.get(source.id)?.status === "active"
              ? existingBySourceId.get(source.id)?.confirmedAt
              : null,
          unsubscribedAt: null,
        },
        create: {
          subscriberId: subscriber.id,
          sourceId: source.id,
          status: existingBySourceId.get(source.id)?.status === "active" ? "active" : "pending",
          confirmedAt:
            existingBySourceId.get(source.id)?.status === "active"
              ? existingBySourceId.get(source.id)?.confirmedAt
              : null,
        },
      }),
    ),
  );

  await prisma.subscriptionToken.updateMany({
    where: {
      subscriberId: subscriber.id,
      type: "confirm",
      consumedAt: null,
    },
    data: {
      consumedAt: new Date(),
    },
  });

  const token = await prisma.subscriptionToken.create({
    data: {
      token: createSecureToken(),
      subscriberId: subscriber.id,
      type: "confirm",
      expiresAt: new Date(Date.now() + CONFIRM_TOKEN_HOURS * 60 * 60 * 1000),
    },
  });

  return {
    subscriber,
    subscriptions,
    sources: eligibleSources,
    token: token.token,
  };
}

async function ensureSubscriptionToken(params: {
  subscriberId: string;
  type: string;
  subscriptionId?: string | null;
  expiresInDays?: number;
}) {
  const existing = await prisma.subscriptionToken.findFirst({
    where: {
      subscriberId: params.subscriberId,
      type: params.type,
      subscriptionId: params.subscriptionId ?? null,
      consumedAt: null,
      expiresAt: {
        gt: new Date(),
      },
    },
    orderBy: {
      createdAt: "desc",
    },
  });

  if (existing) {
    return existing;
  }

  return prisma.subscriptionToken.create({
    data: {
      token: createSecureToken(),
      subscriberId: params.subscriberId,
      subscriptionId: params.subscriptionId ?? null,
      type: params.type,
      expiresAt: new Date(
        Date.now() + (params.expiresInDays ?? UNSUBSCRIBE_TOKEN_DAYS) * 24 * 60 * 60 * 1000,
      ),
    },
  });
}

export async function confirmSubscriptionToken(tokenValue: string) {
  const token = await prisma.subscriptionToken.findUnique({
    where: { token: tokenValue },
    include: {
      subscriber: true,
    },
  });

  if (!token || token.type !== "confirm") {
    return { status: "invalid" as const };
  }

  if (token.consumedAt) {
    return { status: "already-confirmed" as const, subscriber: token.subscriber };
  }

  if (token.expiresAt < new Date()) {
    return { status: "expired" as const };
  }

  const activatedAt = new Date();

  const result = await prisma.$transaction(async (tx) => {
    const subscriber = await tx.emailSubscriber.update({
      where: { id: token.subscriberId },
      data: {
        status: "active",
        activatedAt,
      },
    });

    await tx.subscriberSourceSubscription.updateMany({
      where: {
        subscriberId: token.subscriberId,
        status: "pending",
      },
      data: {
        status: "active",
        confirmedAt: activatedAt,
        unsubscribedAt: null,
      },
    });

    await tx.subscriptionToken.update({
      where: { id: token.id },
      data: {
        consumedAt: activatedAt,
      },
    });

    const activeSubscriptions = await tx.subscriberSourceSubscription.findMany({
      where: {
        subscriberId: token.subscriberId,
        status: "active",
      },
      include: {
        source: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    const manageToken = await tx.subscriptionToken.findFirst({
      where: {
        subscriberId: token.subscriberId,
        subscriptionId: null,
        type: "manage",
        consumedAt: null,
        expiresAt: { gt: activatedAt },
      },
      orderBy: { createdAt: "desc" },
    }) ?? await tx.subscriptionToken.create({
      data: {
        token: createSecureToken(),
        subscriberId: token.subscriberId,
        type: "manage",
        expiresAt: new Date(Date.now() + MANAGE_TOKEN_DAYS * 24 * 60 * 60 * 1000),
      },
    });

    const unsubscribeToken = await tx.subscriptionToken.findFirst({
      where: {
        subscriberId: token.subscriberId,
        subscriptionId: null,
        type: "unsubscribe",
        consumedAt: null,
        expiresAt: { gt: activatedAt },
      },
      orderBy: { createdAt: "desc" },
    }) ?? await tx.subscriptionToken.create({
      data: {
        token: createSecureToken(),
        subscriberId: token.subscriberId,
        type: "unsubscribe",
        expiresAt: new Date(Date.now() + UNSUBSCRIBE_TOKEN_DAYS * 24 * 60 * 60 * 1000),
      },
    });

    return {
      subscriber,
      sourceNames: activeSubscriptions.map((subscription) => subscription.source.name),
      manageToken: manageToken.token,
      unsubscribeToken: unsubscribeToken.token,
    };
  });

  return { status: "success" as const, ...result };
}

export async function unsubscribeByToken(input: unknown) {
  const parsed = unsubscribeSchema.parse(input);
  const token = await prisma.subscriptionToken.findUnique({
    where: { token: parsed.token },
  });

  if (!token || token.type !== "unsubscribe" || token.consumedAt || token.expiresAt < new Date()) {
    return { status: "invalid" as const };
  }

  const timestamp = new Date();

  await prisma.$transaction(async (tx) => {
    if (token.subscriptionId) {
      await tx.subscriberSourceSubscription.update({
        where: { id: token.subscriptionId },
        data: {
          status: "unsubscribed",
          unsubscribedAt: timestamp,
        },
      });
      const remainingActive = await tx.subscriberSourceSubscription.count({
        where: {
          subscriberId: token.subscriberId,
          status: "active",
        },
      });

      await tx.emailSubscriber.update({
        where: { id: token.subscriberId },
        data: {
          status: remainingActive > 0 ? "active" : "unsubscribed",
        },
      });
    } else {
      await tx.subscriberSourceSubscription.updateMany({
        where: { subscriberId: token.subscriberId },
        data: {
          status: "unsubscribed",
          unsubscribedAt: timestamp,
        },
      });
      await tx.emailSubscriber.update({
        where: { id: token.subscriberId },
        data: {
          status: "unsubscribed",
        },
      });
    }

    await tx.subscriptionToken.update({
      where: { id: token.id },
      data: {
        consumedAt: timestamp,
      },
    });
  });

  return { status: "success" as const };
}

export async function getManageSession(input: unknown) {
  const parsed = manageLookupSchema.parse(input);
  const token = await prisma.subscriptionToken.findUnique({
    where: { token: parsed.token },
    include: {
      subscriber: {
        include: {
          subscriptions: {
            where: {
              source: {
                isPublic: true,
              },
            },
            include: {
              source: {
                select: {
                  id: true,
                  slug: true,
                  name: true,
                  description: true,
                  rootUrl: true,
                  category: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (!token || token.type !== "manage" || token.consumedAt || token.expiresAt < new Date()) {
    return { status: "invalid" as const };
  }

  const sources = await listPublicTrackedSources();
  const subscriber = token.subscriber;
  const activeSourceIds = subscriber.subscriptions
    .filter((subscription) => subscription.status === "active")
    .map((subscription) => subscription.sourceId);

  const unsubscribeToken = await ensureSubscriptionToken({
    subscriberId: token.subscriberId,
    type: "unsubscribe",
    expiresInDays: UNSUBSCRIBE_TOKEN_DAYS,
  });

  return {
    status: "success" as const,
    token: token.token,
    unsubscribeToken: unsubscribeToken.token,
    subscriber: {
      id: subscriber.id,
      email: subscriber.email,
      status: subscriber.status,
      timezone: subscriber.timezone,
      preferredSendHour: subscriber.preferredSendHour,
      preferredSendMinute: subscriber.preferredSendMinute,
      activeSourceIds,
    },
    sources,
  };
}

export async function listRecentPublicUpdates(limit = 24) {
  const registry = await getSourceRegistryIndex();
  const updates = await prisma.sourceUpdate.findMany({
    where: {
      isPublic: true,
      source: {
        isActive: true,
        isPublic: true,
      },
    },
    orderBy: [
      { targetDate: "desc" },
      { publishedDate: "desc" },
      { createdAt: "desc" },
    ],
    take: Math.max(limit * 4, 48),
    include: {
      source: {
        select: {
          id: true,
          slug: true,
          name: true,
          category: true,
          timezone: true,
          rootUrl: true,
        },
      },
    },
  });

  return updates
    .filter((update) => {
      const registryMeta = registry.get(update.source.slug);
      return !registryMeta?.isReviewOnly && acceptanceStateFor(update.source.slug, registryMeta?.reviewMode || "automatic").acceptanceTier === "stable";
    })
    .slice(0, limit)
    .map((update) => ({
      id: update.id,
      sourceId: update.sourceId,
      sourceSlug: update.source.slug,
      sourceName: update.source.name,
      sourceCategory: update.source.category,
      sourceTimezone: update.source.timezone,
      sourceRootUrl: update.source.rootUrl,
      slug: update.slug,
      title: update.title,
      label: update.label,
      date: (update.publishedDate || update.updatedDate || update.targetDate).toISOString().slice(0, 10),
      summary: update.summary || "",
      bodyText: update.bodyText || "",
      officialUrl: update.sourceUrl,
      matchedKeywords: parseJsonList(update.matchedKeywordsJson) || [],
    }));
}

export async function listPublicSourceRouteEntries() {
  const sources = await listPublicTrackedSources();

  return sources.map((source) => ({
    slug: source.slug,
    lastModified: source.updatedAt,
  }));
}

export async function listPublicUpdateRouteEntries() {
  const registry = await getSourceRegistryIndex();
  const updates = await prisma.sourceUpdate.findMany({
    where: {
      isPublic: true,
      source: {
        isActive: true,
        isPublic: true,
      },
    },
    orderBy: [
      { targetDate: "desc" },
      { publishedDate: "desc" },
      { createdAt: "desc" },
    ],
    select: {
      slug: true,
      targetDate: true,
      publishedDate: true,
      updatedDate: true,
      createdAt: true,
      source: {
        select: {
          slug: true,
        },
      },
    },
  });

  return updates
    .filter((update) => {
      const registryMeta = registry.get(update.source.slug);
      return !registryMeta?.isReviewOnly && acceptanceStateFor(update.source.slug, registryMeta?.reviewMode || "automatic").acceptanceTier === "stable";
    })
    .map((update) => ({
      sourceSlug: update.source.slug,
      slug: update.slug,
      lastModified:
        update.updatedDate ||
        update.publishedDate ||
        update.targetDate ||
        update.createdAt,
    }));
}

export async function getPublicSourcePageData(slug: string) {
  const registryMeta = await getSourceRegistryMeta(slug);
  const source = await prisma.trackedSource.findFirst({
    where: {
      slug,
      isActive: true,
      isPublic: true,
    },
    include: {
      _count: {
        select: {
          subscriptions: {
            where: { status: "active" },
          },
          updates: {
            where: { isPublic: true },
          },
        },
      },
      updates: {
        where: { isPublic: true },
        orderBy: [
          { targetDate: "desc" },
          { publishedDate: "desc" },
          { createdAt: "desc" },
        ],
        take: 6,
      },
    },
  });

  if (!source) {
    return null;
  }

  const publicState = derivePublicState(source.slug, source._count.updates, registryMeta);
  const updates = registryMeta.isReviewOnly || publicState.acceptanceTier !== "stable"
    ? []
    : source.updates.map((update) => ({
      id: update.id,
      slug: update.slug,
      title: update.title,
      label: update.label,
      date: (update.publishedDate || update.updatedDate || update.targetDate).toISOString().slice(0, 10),
      summary: update.summary || "",
      officialUrl: update.sourceUrl,
    }));

  return {
    id: source.id,
    slug: source.slug,
    title: source.name,
    summary: sourceSummary(source),
    description: source.description,
    officialUrl: source.rootUrl,
    rootUrl: source.rootUrl,
    category: source.category,
    timezone: source.timezone,
    adapterType: source.adapterType,
    sourceTypeLabel: sourceTypeLabel(source.sourceType),
    sourceTier: sourceTierFor(source.sourceType),
    sourceTierLabel: sourceTierLabel(sourceTierFor(source.sourceType)),
    sourceType: source.sourceType,
    automationMode: source.automationMode,
    reviewMode: publicState.reviewMode,
    reviewModeLabel: publicState.reviewModeLabel,
    trustTier: source.trustTier,
    trustLabel: trustLabel(source.trustTier),
    organizationName: source.organizationName,
    audience: sourceAudience(source),
    coverage: buildSourceCoverage(source),
    digestHighlights: sourceDigestHighlights(source),
    isLive: publicState.isLive,
    isSubscribable: publicState.isSubscribable,
    readinessLabel: publicState.readinessLabel,
    readinessDescription: publicState.readinessDescription,
    ctaMode: publicState.ctaMode,
    acceptanceTier: publicState.acceptanceTier,
    acceptanceLabel: publicState.acceptanceLabel,
    acceptanceDescription: publicState.acceptanceDescription,
    sampleUpdates: updates,
    includeKeywords: parseJsonList(source.includeKeywordsJson) || [],
    seedUrls: parseJsonList(source.seedUrlsJson) || [],
    activeSubscriberCount: source._count.subscriptions,
    publicUpdateCount: publicState.publicUpdateCount,
  };
}

export async function getWorkspaceTrackedSourceBySlug(slug: string) {
  const source = await prisma.trackedSource.findUnique({
    where: { slug },
    include: {
      _count: {
        select: {
          subscriptions: {
            where: { status: "active" },
          },
          sourceSubmissions: true,
          updates: true,
          reviewItems: true,
          runs: true,
        },
      },
    },
  });

  if (!source) {
    return null;
  }

  const [registryMeta, recentRuns, recentUpdates, recentReviewItems] = await Promise.all([
    getSourceRegistryMeta(source.slug),
    prisma.sourceRun.findMany({
      where: { sourceId: source.id },
      orderBy: [{ targetDate: "desc" }, { finishedAt: "desc" }],
      take: 5,
      select: {
        id: true,
        targetDate: true,
        status: true,
        adapterName: true,
        automationLevel: true,
        candidateCount: true,
        insertedCount: true,
        updatedCount: true,
        reviewItemCount: true,
        finishedAt: true,
      },
    }),
    prisma.sourceUpdate.findMany({
      where: { sourceId: source.id },
      orderBy: [{ targetDate: "desc" }, { publishedDate: "desc" }, { createdAt: "desc" }],
      take: 5,
      select: {
        id: true,
        slug: true,
        title: true,
        label: true,
        isPublic: true,
        targetDate: true,
        publishedDate: true,
        sourceUrl: true,
      },
    }),
    prisma.sourceReviewItem.findMany({
      where: { sourceId: source.id },
      orderBy: [{ targetDate: "desc" }, { createdAt: "desc" }],
      take: 5,
      select: {
        id: true,
        targetDate: true,
        status: true,
        priority: true,
        queueReason: true,
        summary: true,
        seedUrl: true,
        createdAt: true,
      },
    }),
  ]);
  const acceptance = acceptanceStateFor(source.slug, registryMeta.reviewMode);

  return {
    id: source.id,
    slug: source.slug,
    name: source.name,
    organizationName: source.organizationName || "",
    description: source.description || "",
    rootUrl: source.rootUrl,
    category: source.category,
    adapterType: source.adapterType,
    sourceType: source.sourceType,
    automationMode: source.automationMode,
    timezone: source.timezone,
    cadence: source.cadence,
    isActive: source.isActive,
    isPublic: source.isPublic,
    reviewMode: registryMeta.reviewMode,
    reviewModeLabel: registryMeta.reviewModeLabel,
    acceptanceTier: acceptance.acceptanceTier,
    acceptanceLabel: acceptance.acceptanceLabel,
    acceptanceDescription: acceptance.acceptanceDescription,
    includeKeywords: parseJsonList(source.includeKeywordsJson) || [],
    seedUrls: parseJsonList(source.seedUrlsJson) || [],
    lastSuccessfulRunAt: source.lastSuccessfulRunAt?.toISOString() || null,
    createdAt: source.createdAt.toISOString(),
    updatedAt: source.updatedAt.toISOString(),
    counts: {
      activeSubscriptions: source._count.subscriptions,
      linkedRequests: source._count.sourceSubmissions,
      updates: source._count.updates,
      reviewItems: source._count.reviewItems,
      runs: source._count.runs,
    },
    recentRuns: recentRuns.map((run) => ({
      id: run.id,
      targetDate: run.targetDate.toISOString().slice(0, 10),
      status: run.status,
      adapterName: run.adapterName,
      automationLevel: run.automationLevel || "",
      candidateCount: run.candidateCount,
      insertedCount: run.insertedCount,
      updatedCount: run.updatedCount,
      reviewItemCount: run.reviewItemCount,
      finishedAt: run.finishedAt.toISOString(),
    })),
    recentUpdates: recentUpdates.map((update) => ({
      id: update.id,
      slug: update.slug,
      title: update.title,
      label: update.label,
      isPublic: update.isPublic,
      date: (update.publishedDate || update.targetDate).toISOString().slice(0, 10),
      sourceUrl: update.sourceUrl,
    })),
    recentReviewItems: recentReviewItems.map((item) => ({
      id: item.id,
      targetDate: item.targetDate.toISOString().slice(0, 10),
      status: item.status,
      priority: item.priority,
      queueReason: item.queueReason,
      summary: item.summary,
      seedUrl: item.seedUrl || "",
      createdAt: item.createdAt.toISOString(),
    })),
  };
}

export async function getWorkspaceTrackedSourceActivity(slug: string) {
  return getWorkspaceTrackedSourceActivityWithFilters(slug, {});
}

type WorkspaceTrackedSourceActivityFilters = {
  targetDate?: string;
  runStatus?: string;
  updateVisibility?: string;
  reviewStatus?: string;
};

function normalizeActivityDate(value: string | undefined) {
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "";
}

function normalizeRunStatus(value: string | undefined) {
  const allowed = new Set(["success", "review_required", "failed", "empty", "skipped", "timeout"]);
  return value && allowed.has(value) ? value : "";
}

function normalizeUpdateVisibility(value: string | undefined) {
  return value === "public" || value === "private" ? value : "";
}

function normalizeReviewStatus(value: string | undefined) {
  const allowed = new Set(["open", "reviewing", "resolved", "dismissed"]);
  return value && allowed.has(value) ? value : "";
}

function matchesTargetDate(value: Date, targetDate: string) {
  return !targetDate || value.toISOString().slice(0, 10) === targetDate;
}

export async function getWorkspaceTrackedSourceActivityWithFilters(
  slug: string,
  rawFilters: WorkspaceTrackedSourceActivityFilters,
) {
  const source = await prisma.trackedSource.findUnique({
    where: { slug },
    select: {
      id: true,
      slug: true,
      name: true,
      isPublic: true,
      rootUrl: true,
      lastSuccessfulRunAt: true,
    },
  });

  if (!source) {
    return null;
  }

  const filters = {
    targetDate: normalizeActivityDate(rawFilters.targetDate),
    runStatus: normalizeRunStatus(rawFilters.runStatus),
    updateVisibility: normalizeUpdateVisibility(rawFilters.updateVisibility),
    reviewStatus: normalizeReviewStatus(rawFilters.reviewStatus),
  };
  const runWhere = {
    sourceId: source.id,
    ...(filters.runStatus ? { status: filters.runStatus } : {}),
  };
  const updateWhere = {
    sourceId: source.id,
    ...(filters.updateVisibility === "public"
      ? { isPublic: true }
      : filters.updateVisibility === "private"
        ? { isPublic: false }
        : {}),
  };
  const reviewWhere = {
    sourceId: source.id,
    ...(filters.reviewStatus ? { status: filters.reviewStatus } : {}),
  };

  const [runs, updates, reviewItems] = await Promise.all([
    prisma.sourceRun.findMany({
      where: runWhere,
      orderBy: [{ targetDate: "desc" }, { finishedAt: "desc" }],
      take: 30,
      select: {
        id: true,
        targetDate: true,
        status: true,
        adapterName: true,
        automationLevel: true,
        durationMs: true,
        candidateCount: true,
        insertedCount: true,
        updatedCount: true,
        reviewItemCount: true,
        finishedAt: true,
      },
    }),
    prisma.sourceUpdate.findMany({
      where: updateWhere,
      orderBy: [{ targetDate: "desc" }, { publishedDate: "desc" }, { createdAt: "desc" }],
      take: 30,
      select: {
        id: true,
        slug: true,
        title: true,
        label: true,
        summary: true,
        isPublic: true,
        targetDate: true,
        publishedDate: true,
        sourceUrl: true,
      },
    }),
    prisma.sourceReviewItem.findMany({
      where: reviewWhere,
      orderBy: [{ targetDate: "desc" }, { createdAt: "desc" }],
      take: 30,
      select: {
        id: true,
        targetDate: true,
        status: true,
        priority: true,
        queueReason: true,
        summary: true,
        seedUrl: true,
        createdAt: true,
        resolvedAt: true,
      },
    }),
  ]);

  const filteredRuns = runs.filter((run) => matchesTargetDate(run.targetDate, filters.targetDate));
  const filteredUpdates = updates.filter((update) =>
    matchesTargetDate(update.targetDate, filters.targetDate),
  );
  const filteredReviewItems = reviewItems.filter((item) =>
    matchesTargetDate(item.targetDate, filters.targetDate),
  );
  const latestRecordedRun = runs[0];

  return {
    source,
    filters,
    latestRecordedRun: latestRecordedRun
      ? {
          id: latestRecordedRun.id,
          targetDate: latestRecordedRun.targetDate.toISOString().slice(0, 10),
          status: latestRecordedRun.status,
          finishedAt: latestRecordedRun.finishedAt.toISOString(),
        }
      : null,
    lastSuccessfulRunAt: source.lastSuccessfulRunAt?.toISOString() || null,
    stats: {
      runCount: filteredRuns.length,
      successfulRunCount: filteredRuns.filter((run) => run.status === "success").length,
      updateCount: filteredUpdates.length,
      publicUpdateCount: filteredUpdates.filter((update) => update.isPublic).length,
      reviewItemCount: filteredReviewItems.length,
      openReviewItemCount: filteredReviewItems.filter((item) => item.status === "open" || item.status === "reviewing").length,
    },
    runs: filteredRuns.map((run) => ({
      id: run.id,
      targetDate: run.targetDate.toISOString().slice(0, 10),
      status: run.status,
      adapterName: run.adapterName,
      automationLevel: run.automationLevel || "",
      durationMs: run.durationMs,
      candidateCount: run.candidateCount,
      insertedCount: run.insertedCount,
      updatedCount: run.updatedCount,
      reviewItemCount: run.reviewItemCount,
      finishedAt: run.finishedAt.toISOString(),
    })),
    updates: filteredUpdates.map((update) => ({
      id: update.id,
      slug: update.slug,
      title: update.title,
      label: update.label,
      summary: update.summary || "",
      isPublic: update.isPublic,
      date: (update.publishedDate || update.targetDate).toISOString().slice(0, 10),
      sourceUrl: update.sourceUrl,
    })),
    reviewItems: filteredReviewItems.map((item) => ({
      id: item.id,
      targetDate: item.targetDate.toISOString().slice(0, 10),
      status: item.status,
      priority: item.priority,
      queueReason: item.queueReason,
      summary: item.summary,
      seedUrl: item.seedUrl || "",
      createdAt: item.createdAt.toISOString(),
      resolvedAt: item.resolvedAt?.toISOString() || null,
    })),
  };
}

export async function getWorkspaceTrackedSourceRunDetail(slug: string, runId: string) {
  const source = await prisma.trackedSource.findUnique({
    where: { slug },
    select: {
      id: true,
      slug: true,
      name: true,
    },
  });

  if (!source) {
    return null;
  }

  const run = await prisma.sourceRun.findFirst({
    where: {
      id: runId,
      sourceId: source.id,
    },
    select: {
      id: true,
      targetDate: true,
      adapterName: true,
      status: true,
      errorClass: true,
      automationLevel: true,
      attemptCount: true,
      durationMs: true,
      candidateCount: true,
      fetchedCount: true,
      normalizedCount: true,
      insertedCount: true,
      updatedCount: true,
      reviewItemCount: true,
      notesJson: true,
      metadataJson: true,
      startedAt: true,
      finishedAt: true,
      createdAt: true,
    },
  });

  if (!run) {
    return null;
  }

  const notesPayload = parseJsonValue(run.notesJson) as
    | { notes?: unknown; review_items?: unknown }
    | null;
  const metadata = parseJsonValue(run.metadataJson);
  const notes = Array.isArray(notesPayload?.notes)
    ? notesPayload?.notes.filter((item): item is string => typeof item === "string")
    : [];
  const reviewItems = Array.isArray(notesPayload?.review_items)
    ? notesPayload?.review_items
    : [];
  const runTargetDate = run.targetDate.toISOString().slice(0, 10);
  const [candidateUpdates, candidateReviewItems] = await Promise.all([
    prisma.sourceUpdate.findMany({
      where: {
        sourceId: source.id,
      },
      orderBy: [{ createdAt: "desc" }, { publishedDate: "desc" }],
      take: 20,
      select: {
        id: true,
        slug: true,
        title: true,
        isPublic: true,
        targetDate: true,
        createdAt: true,
      },
    }),
    prisma.sourceReviewItem.findMany({
      where: {
        sourceId: source.id,
      },
      orderBy: [{ createdAt: "desc" }],
      take: 20,
      select: {
        id: true,
        summary: true,
        status: true,
        targetDate: true,
        createdAt: true,
      },
    }),
  ]);
  const relatedUpdates = candidateUpdates
    .filter((item) => matchesTargetDate(item.targetDate, runTargetDate))
    .slice(0, 5);
  const relatedReviewItems = candidateReviewItems
    .filter((item) => matchesTargetDate(item.targetDate, runTargetDate))
    .slice(0, 5);

  return {
    source,
    run: {
      id: run.id,
      targetDate: run.targetDate.toISOString().slice(0, 10),
      adapterName: run.adapterName,
      status: run.status,
      errorClass: run.errorClass || "",
      automationLevel: run.automationLevel || "",
      attemptCount: run.attemptCount,
      durationMs: run.durationMs,
      candidateCount: run.candidateCount,
      fetchedCount: run.fetchedCount,
      normalizedCount: run.normalizedCount,
      insertedCount: run.insertedCount,
      updatedCount: run.updatedCount,
      reviewItemCount: run.reviewItemCount,
      startedAt: run.startedAt.toISOString(),
      finishedAt: run.finishedAt.toISOString(),
      createdAt: run.createdAt.toISOString(),
      notes,
      reviewItems,
      metadata,
    },
    relatedArtifacts: {
      updates: relatedUpdates.map((item) => ({
        id: item.id,
        slug: item.slug,
        title: item.title,
        isPublic: item.isPublic,
        createdAt: item.createdAt.toISOString(),
      })),
      reviewItems: relatedReviewItems.map((item) => ({
        id: item.id,
        summary: item.summary,
        status: item.status,
        createdAt: item.createdAt.toISOString(),
      })),
    },
  };
}

export async function getWorkspaceTrackedSourceUpdateDetail(slug: string, updateSlug: string) {
  const source = await prisma.trackedSource.findUnique({
    where: { slug },
    select: {
      id: true,
      slug: true,
      name: true,
      category: true,
      timezone: true,
      rootUrl: true,
      includeKeywordsJson: true,
    },
  });

  if (!source) {
    return null;
  }

  const update = await prisma.sourceUpdate.findFirst({
    where: {
      sourceId: source.id,
      slug: updateSlug,
    },
    select: {
      id: true,
      slug: true,
      title: true,
      sourceUrl: true,
      targetDate: true,
      publishedDate: true,
      updatedDate: true,
      summary: true,
      bodyText: true,
      label: true,
      matchedKeywordsJson: true,
      isPublic: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  if (!update) {
    return null;
  }

  const related = await prisma.sourceUpdate.findMany({
    where: {
      sourceId: source.id,
      id: { not: update.id },
    },
    orderBy: [{ targetDate: "desc" }, { publishedDate: "desc" }, { createdAt: "desc" }],
    take: 5,
    select: {
      slug: true,
      title: true,
      label: true,
      isPublic: true,
    },
  });

  const firstBodyLine = (update.bodyText || "")
    .split(/\n+/)
    .map((item) => item.trim())
    .filter(Boolean)[0];

  return {
    source: {
      slug: source.slug,
      name: source.name,
      category: source.category,
      timezone: source.timezone,
      rootUrl: source.rootUrl,
      includeKeywords: parseJsonList(source.includeKeywordsJson) || [],
    },
    update: {
      id: update.id,
      slug: update.slug,
      title: update.title,
      sourceUrl: update.sourceUrl,
      date: (update.publishedDate || update.updatedDate || update.targetDate).toISOString().slice(0, 10),
      targetDate: update.targetDate.toISOString().slice(0, 10),
      summary: update.summary || "",
      bodyText: update.bodyText || "",
      firstBodyLine: firstBodyLine || "",
      label: update.label,
      matchedKeywords: parseJsonList(update.matchedKeywordsJson) || [],
      isPublic: update.isPublic,
      createdAt: update.createdAt.toISOString(),
      updatedAt: update.updatedAt.toISOString(),
    },
    relatedUpdates: related.map((item) => ({
      slug: item.slug,
      title: item.title,
      label: item.label,
      isPublic: item.isPublic,
    })),
  };
}

export async function getWorkspaceTrackedSourceReviewItemDetail(slug: string, reviewItemId: string) {
  const source = await prisma.trackedSource.findUnique({
    where: { slug },
    select: {
      id: true,
      slug: true,
      name: true,
      category: true,
      timezone: true,
      rootUrl: true,
    },
  });

  if (!source) {
    return null;
  }

  const reviewItem = await prisma.sourceReviewItem.findFirst({
    where: {
      id: reviewItemId,
      sourceId: source.id,
    },
    include: {
      source: {
        select: {
          slug: true,
          name: true,
          rootUrl: true,
          description: true,
          includeKeywordsJson: true,
          seedUrlsJson: true,
        },
      },
    },
  });

  if (!reviewItem) {
    return null;
  }

  const [details, relatedReviewItems] = await Promise.all([
    buildReviewItemDetails(reviewItem),
    prisma.sourceReviewItem.findMany({
      where: {
        sourceId: source.id,
        id: { not: reviewItem.id },
      },
      orderBy: [{ targetDate: "desc" }, { createdAt: "desc" }],
      take: 5,
      select: {
        id: true,
        targetDate: true,
        status: true,
        priority: true,
        summary: true,
      },
    }),
  ]);

  return {
    source,
    reviewItem: {
      id: reviewItem.id,
      targetDate: reviewItem.targetDate.toISOString().slice(0, 10),
      status: reviewItem.status,
      priority: reviewItem.priority,
      queueReason: reviewItem.queueReason,
      summary: reviewItem.summary,
      seedUrl: reviewItem.seedUrl || "",
      dedupeKey: reviewItem.dedupeKey,
      createdAt: reviewItem.createdAt.toISOString(),
      resolvedAt: reviewItem.resolvedAt?.toISOString() || null,
      details,
      rawDetailsJson: reviewItem.detailsJson,
    },
    relatedReviewItems: relatedReviewItems.map((item) => ({
      id: item.id,
      targetDate: item.targetDate.toISOString().slice(0, 10),
      status: item.status,
      priority: item.priority,
      summary: item.summary,
    })),
  };
}

export async function getPublicUpdatePageData(sourceSlug: string, updateSlug: string) {
  const registryMeta = await getSourceRegistryMeta(sourceSlug);
  if (registryMeta.isReviewOnly || acceptanceStateFor(sourceSlug, registryMeta.reviewMode).acceptanceTier !== "stable") {
    return null;
  }

  const update = await prisma.sourceUpdate.findFirst({
    where: {
      slug: updateSlug,
      isPublic: true,
      source: {
        slug: sourceSlug,
        isActive: true,
        isPublic: true,
      },
    },
    include: {
      source: {
        select: {
          slug: true,
          name: true,
          category: true,
          timezone: true,
          rootUrl: true,
          includeKeywordsJson: true,
        },
      },
    },
  });

  if (!update) {
    return null;
  }

  const related = await prisma.sourceUpdate.findMany({
    where: {
      sourceId: update.sourceId,
      isPublic: true,
      id: { not: update.id },
    },
    orderBy: [
      { targetDate: "desc" },
      { publishedDate: "desc" },
      { createdAt: "desc" },
    ],
    take: 3,
    select: {
      slug: true,
      title: true,
      label: true,
    },
  });

  const firstBodyLine = (update.bodyText || "")
    .split(/\n+/)
    .map((item) => item.trim())
    .filter(Boolean)[0];

  const bodyPoints = uniqueList([
    update.summary,
    firstBodyLine,
    (parseJsonList(update.matchedKeywordsJson) || []).length
      ? `Matched keywords: ${(parseJsonList(update.matchedKeywordsJson) || []).slice(0, 6).join(", ")}.`
      : null,
    "This page is published selectively rather than mirroring every private daily digest.",
  ]);

  return {
    id: update.id,
    slug: update.slug,
    sourceSlug: update.source.slug,
    sourceName: update.source.name,
    sourceCategory: update.source.category,
    sourceTimezone: update.source.timezone,
    sourceRootUrl: update.source.rootUrl,
    title: update.title,
    label: update.label,
    date: (update.publishedDate || update.updatedDate || update.targetDate).toISOString().slice(0, 10),
    summary: update.summary || "",
    officialUrl: update.sourceUrl,
    bodyPoints,
    matchedKeywords: parseJsonList(update.matchedKeywordsJson) || [],
    relatedUpdates: related.map((item) => ({
      slug: item.slug,
      title: item.title,
      label: item.label,
    })),
  };
}

export async function updateManagedSubscription(input: unknown) {
  const parsed = manageSubscriptionSchema.parse(input);
  const token = await prisma.subscriptionToken.findUnique({
    where: { token: parsed.token },
  });

  if (!token || token.type !== "manage" || token.consumedAt || token.expiresAt < new Date()) {
    return { status: "invalid" as const };
  }

  const sources = await prisma.trackedSource.findMany({
    where: {
      id: { in: parsed.sourceIds },
      isActive: true,
      isPublic: true,
      updates: {
        some: { isPublic: true },
      },
    },
    select: {
      id: true,
      slug: true,
      name: true,
    },
  });
  const eligibleSources = await filterSubscriptionEligibleSources(sources);

  if (!eligibleSources.length) {
    throw new Error("No live sources were selected.");
  }

  const sourceIds = eligibleSources.map((source) => source.id);
  const timestamp = new Date();

  await prisma.$transaction(async (tx) => {
    await tx.emailSubscriber.update({
      where: { id: token.subscriberId },
      data: {
        status: "active",
        timezone: parsed.timezone,
        preferredSendHour: parsed.preferredSendHour,
        preferredSendMinute: parsed.preferredSendMinute,
        lastManagedAt: timestamp,
      },
    });

    const existing = await tx.subscriberSourceSubscription.findMany({
      where: {
        subscriberId: token.subscriberId,
      },
      select: {
        id: true,
        sourceId: true,
      },
    });

    const existingIds = new Set(existing.map((item) => item.sourceId));

    for (const sourceId of sourceIds) {
      if (existingIds.has(sourceId)) {
        await tx.subscriberSourceSubscription.update({
          where: {
            subscriberId_sourceId: {
              subscriberId: token.subscriberId,
              sourceId,
            },
          },
          data: {
            status: "active",
            confirmedAt: timestamp,
            unsubscribedAt: null,
          },
        });
      } else {
        await tx.subscriberSourceSubscription.create({
          data: {
            subscriberId: token.subscriberId,
            sourceId,
            status: "active",
            confirmedAt: timestamp,
          },
        });
      }
    }

    await tx.subscriberSourceSubscription.updateMany({
      where: {
        subscriberId: token.subscriberId,
        sourceId: { notIn: sourceIds },
        status: { in: ["active", "pending"] },
      },
      data: {
        status: "unsubscribed",
        unsubscribedAt: timestamp,
      },
    });
  });

  const refreshedManageToken = await ensureSubscriptionToken({
    subscriberId: token.subscriberId,
    type: "manage",
    expiresInDays: MANAGE_TOKEN_DAYS,
  });
  const unsubscribeToken = await ensureSubscriptionToken({
    subscriberId: token.subscriberId,
    type: "unsubscribe",
    expiresInDays: UNSUBSCRIBE_TOKEN_DAYS,
  });

  return {
    status: "success" as const,
    sourceNames: sources.map((source) => source.name),
    manageToken: refreshedManageToken.token,
    unsubscribeToken: unsubscribeToken.token,
  };
}

export async function updateTrackedSource(slug: string, input: unknown) {
  const parsed = trackedSourceUpdateSchema.parse(input);
  const existing = await prisma.trackedSource.findUnique({
    where: { slug },
    select: { id: true },
  });

  if (!existing) {
    throw new Error("Tracked source not found.");
  }

  return prisma.trackedSource.update({
    where: { id: existing.id },
    data: {
      name: parsed.name,
      organizationName: parsed.organizationName || null,
      description: parsed.description || null,
      rootUrl: parsed.rootUrl,
      category: parsed.category,
      adapterType: parsed.adapterType,
      sourceType: parsed.sourceType,
      automationMode: parsed.automationMode,
      timezone: parsed.timezone,
      cadence: parsed.cadence,
      isActive: parsed.isActive,
      isPublic: parsed.isPublic,
      seedUrlsJson: JSON.stringify(uniqueList(parsed.seedUrls)),
      includeKeywordsJson: JSON.stringify(uniqueList(parsed.includeKeywords)),
    },
  });
}

export async function importMissingTrackedSourcesFromManifest() {
  const manifest = await loadSourceManifest();
  const existing = await prisma.trackedSource.findMany({
    select: {
      slug: true,
    },
  });
  const existingSlugSet = new Set(existing.map((item) => item.slug));
  const missing = manifest.filter((item) => !existingSlugSet.has(item.slug));

  for (const source of missing) {
    await prisma.trackedSource.create({
      data: {
        slug: source.slug,
        name: source.name,
        organizationName: source.organizationName || null,
        description: source.description || null,
        rootUrl: source.rootUrl,
        category: source.category,
        adapterType: source.adapterType,
        sourceType: source.sourceType,
        automationMode: source.automationMode,
        language: source.language,
        trustTier: source.trustTier,
        includeKeywordsJson: jsonArrayOrNull(source.includeKeywords),
        excludeKeywordsJson: jsonArrayOrNull(source.excludeKeywords),
        seedUrlsJson: jsonArrayOrNull(source.seedUrls),
        detailPatternsJson: jsonArrayOrNull(source.detailPatterns),
        timezone: source.timezone,
        cadence: source.cadence,
        isActive: source.isActive,
        isPublic: source.isPublic,
      },
    });
  }

  return {
    createdCount: missing.length,
    createdSlugs: missing.map((item) => item.slug),
    skippedCount: manifest.length - missing.length,
  };
}

export async function createSourceSubmission(input: unknown) {
  const parsed = sourceSubmissionSchema.parse(input);
  return prisma.sourceSubmission.create({
    data: {
      siteName: parsed.siteName,
      siteUrl: parsed.siteUrl,
      description: parsed.description,
      contactEmail: parsed.contactEmail || null,
      requestedCategory: parsed.requestedCategory || null,
      status: "new",
    },
  });
}

export async function createFeedbackSubmission(input: unknown) {
  const parsed = feedbackSubmissionSchema.parse(input);
  return prisma.feedbackSubmission.create({
    data: {
      type: parsed.type,
      message: parsed.message,
      email: parsed.email || null,
      page: parsed.page || null,
      status: "new",
    },
  });
}

export async function reviewSourceSubmission(id: string, input: unknown) {
  const parsed = sourceSubmissionReviewSchema.parse(input);
  const trackedSourceId = parsed.trackedSourceId || null;

  if (parsed.status === "implemented" && !trackedSourceId) {
    throw new Error("Implemented source requests must be linked to a tracked source.");
  }

  if (trackedSourceId) {
    const trackedSource = await prisma.trackedSource.findUnique({
      where: { id: trackedSourceId },
      select: { id: true },
    });

    if (!trackedSource) {
      throw new Error("Tracked source not found.");
    }
  }

  return prisma.sourceSubmission.update({
    where: { id },
    data: {
      status: parsed.status,
      reviewNotes: parsed.reviewNotes || null,
      trackedSourceId,
      reviewedAt: parsed.status === "new" ? null : new Date(),
    },
  });
}

export async function reviewFeedbackSubmission(id: string, input: unknown) {
  const parsed = feedbackReviewSchema.parse(input);
  const resolvedAt =
    parsed.status === "resolved" || parsed.status === "dismissed"
      ? new Date()
      : null;

  return prisma.feedbackSubmission.update({
    where: { id },
    data: {
      status: parsed.status,
      adminNotes: parsed.adminNotes || null,
      resolvedAt,
    },
  });
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

function automationModeForAdapter(adapterType: "hasil" | "generic-html" | "rss" | "manual") {
  switch (adapterType) {
    case "manual":
      return "manual";
    case "rss":
      return "rss";
    default:
      return "html";
  }
}

export async function createTrackedSourceFromSubmission(id: string, input: unknown) {
  const parsed = trackedSourceFromSubmissionSchema.parse(input);
  const submission = await prisma.sourceSubmission.findUnique({
    where: { id },
    select: {
      id: true,
      siteName: true,
      siteUrl: true,
      description: true,
      requestedCategory: true,
      trackedSourceId: true,
      reviewNotes: true,
    },
  });

  if (!submission) {
    throw new Error("Source request not found.");
  }

  if (submission.trackedSourceId) {
    throw new Error("This source request is already linked to a tracked source.");
  }

  const slug = slugify(parsed.slug);

  if (!slug) {
    throw new Error("Tracked source slug is required.");
  }

  const existing = await prisma.trackedSource.findUnique({
    where: { slug },
    select: { id: true },
  });

  if (existing) {
    throw new Error("Tracked source slug already exists.");
  }

  const category = submission.requestedCategory || "other";
  const now = new Date();

  return prisma.$transaction(async (tx) => {
    const trackedSource = await tx.trackedSource.create({
      data: {
        slug,
        name: submission.siteName,
        description: submission.description,
        rootUrl: submission.siteUrl,
        category,
        adapterType: parsed.adapterType,
        sourceType: "official-website",
        automationMode: automationModeForAdapter(parsed.adapterType),
        language: "en",
        trustTier: "official",
        timezone: parsed.timezone,
        cadence: "daily",
        isActive: false,
        isPublic: false,
        seedUrlsJson: JSON.stringify([submission.siteUrl]),
      },
    });

    const reviewNotes = parsed.reviewNotes || submission.reviewNotes || null;

    const updatedSubmission = await tx.sourceSubmission.update({
      where: { id: submission.id },
      data: {
        status: "implemented",
        reviewNotes,
        trackedSourceId: trackedSource.id,
        reviewedAt: now,
      },
    });

    return {
      submission: updatedSubmission,
      trackedSource,
    };
  });
}
