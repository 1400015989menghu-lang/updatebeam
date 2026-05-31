import {
  FEEDBACK_STATUS_LABELS,
  FEEDBACK_TYPE_LABELS,
  SOURCE_CATEGORY_LABELS,
  SOURCE_STATUS_LABELS,
} from "@/lib/monitoring";
import { prisma } from "@/lib/prisma";

type InboxStat = {
  label: string;
  value: number;
};

type SourceRequestStatus = "new" | "reviewing" | "approved" | "rejected" | "implemented";
type FeedbackStatus = "new" | "reviewing" | "resolved" | "dismissed";

export type SourceRequestInboxData = {
  filterStatus: string;
  stats: InboxStat[];
  trackedSourceOptions: Array<{
    id: string;
    name: string;
    slug: string;
  }>;
  items: SourceRequestInboxItem[];
};

export type FeedbackInboxData = {
  filterStatus: string;
  stats: InboxStat[];
  items: FeedbackInboxItem[];
};

export type SourceRequestInboxItem = {
  id: string;
  siteName: string;
  siteUrl: string;
  description: string;
  contactEmail: string | null;
  requestedCategory: string | null;
  requestedCategoryLabel: string;
  status: string;
  statusLabel: string;
  reviewNotes: string | null;
  createdAt: string;
  reviewedAt: string | null;
  trackedSourceId: string | null;
  trackedSourceName: string | null;
  trackedSourceSlug: string | null;
  suggestedSlug: string;
};

export type FeedbackInboxItem = {
  id: string;
  type: string;
  typeLabel: string;
  message: string;
  email: string | null;
  page: string | null;
  status: string;
  statusLabel: string;
  adminNotes: string | null;
  createdAt: string;
  resolvedAt: string | null;
};

function isoDateTimeString(value: Date | string | null | undefined) {
  if (!value) {
    return null;
  }

  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function normalizeStatus<T extends string>(value: string | undefined, allowed: readonly T[]) {
  return allowed.includes(value as T) ? (value as T) : undefined;
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export async function getSourceRequestInboxData(status?: string): Promise<SourceRequestInboxData> {
  const allowedStatuses = ["new", "reviewing", "approved", "rejected", "implemented"] as const;
  const filterStatus = normalizeStatus(status, allowedStatuses) || "";
  const where = filterStatus ? { status: filterStatus } : {};
  const [counts, trackedSourceOptions, items] = await Promise.all([
    Promise.all(
      allowedStatuses.map((value) => prisma.sourceSubmission.count({ where: { status: value } })),
    ),
    prisma.trackedSource.findMany({
      orderBy: [{ name: "asc" }],
      select: {
        id: true,
        name: true,
        slug: true,
      },
    }),
    prisma.sourceSubmission.findMany({
      where,
      orderBy: [{ createdAt: "desc" }],
      take: 30,
      include: {
        trackedSource: {
          select: {
            name: true,
            slug: true,
          },
        },
      },
    }),
  ]);

  return {
    filterStatus,
    stats: allowedStatuses.map((value, index) => ({
      label: SOURCE_STATUS_LABELS[value],
      value: counts[index],
    })),
    trackedSourceOptions,
    items: items.map((item) => ({
      id: item.id,
      siteName: item.siteName,
      siteUrl: item.siteUrl,
      description: item.description,
      contactEmail: item.contactEmail,
      requestedCategory: item.requestedCategory,
      requestedCategoryLabel: SOURCE_CATEGORY_LABELS[item.requestedCategory || "other"] || "Other",
      status: item.status,
      statusLabel: SOURCE_STATUS_LABELS[item.status as SourceRequestStatus] || item.status,
      reviewNotes: item.reviewNotes,
      createdAt: isoDateTimeString(item.createdAt) || "",
      reviewedAt: isoDateTimeString(item.reviewedAt),
      trackedSourceId: item.trackedSourceId,
      trackedSourceName: item.trackedSource?.name || null,
      trackedSourceSlug: item.trackedSource?.slug || null,
      suggestedSlug: slugify(item.siteName) || `source-${item.id.slice(-6)}`,
    })),
  };
}

export async function getFeedbackInboxData(status?: string): Promise<FeedbackInboxData> {
  const allowedStatuses = ["new", "reviewing", "resolved", "dismissed"] as const;
  const filterStatus = normalizeStatus(status, allowedStatuses) || "";
  const where = filterStatus ? { status: filterStatus } : {};
  const [counts, items] = await Promise.all([
    Promise.all(
      allowedStatuses.map((value) => prisma.feedbackSubmission.count({ where: { status: value } })),
    ),
    prisma.feedbackSubmission.findMany({
      where,
      orderBy: [{ createdAt: "desc" }],
      take: 30,
    }),
  ]);

  return {
    filterStatus,
    stats: allowedStatuses.map((value, index) => ({
      label: FEEDBACK_STATUS_LABELS[value],
      value: counts[index],
    })),
    items: items.map((item) => ({
      id: item.id,
      type: item.type,
      typeLabel: FEEDBACK_TYPE_LABELS[item.type] || item.type,
      message: item.message,
      email: item.email,
      page: item.page,
      status: item.status,
      statusLabel: FEEDBACK_STATUS_LABELS[item.status as FeedbackStatus] || item.status,
      adminNotes: item.adminNotes,
      createdAt: isoDateTimeString(item.createdAt) || "",
      resolvedAt: isoDateTimeString(item.resolvedAt),
    })),
  };
}
