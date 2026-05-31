import { readFile } from "node:fs/promises";
import path from "node:path";

export type SourceManifestReviewMode = "automatic" | "hybrid" | "review-only";
export type SourceManifestAcceptanceTier = "stable" | "observe" | "unstable";

export type SourceManifestEntry = {
  slug: string;
  name: string;
  organizationName: string;
  description: string;
  rootUrl: string;
  category: string;
  adapterType: string;
  sourceType: string;
  automationMode: string;
  language: string;
  trustTier: string;
  timezone: string;
  cadence: string;
  isActive: boolean;
  isPublic: boolean;
  includeKeywords: string[];
  excludeKeywords: string[];
  seedUrls: string[];
  detailPatterns: string[];
  reviewMode: SourceManifestReviewMode;
};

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

function normalizeStringList(value: unknown) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter(Boolean);
}

function normalizeReviewMode(value: unknown): SourceManifestReviewMode {
  if (value === "review-only") {
    return "review-only";
  }
  if (value === "hybrid") {
    return "hybrid";
  }
  return "automatic";
}

export function getManifestAcceptance(slug: string, reviewMode: SourceManifestReviewMode) {
  if (reviewMode === "review-only") {
    return {
      tier: "unstable" as const,
      label: "Manual review only",
    };
  }

  if (STABLE_ACCEPTANCE_SLUGS.has(slug)) {
    return {
      tier: "stable" as const,
      label: "Stable in local acceptance",
    };
  }

  if (OBSERVE_ACCEPTANCE_SLUGS.has(slug)) {
    return {
      tier: "observe" as const,
      label: "Observed, verify closely",
    };
  }

  if (UNSTABLE_ACCEPTANCE_SLUGS.has(slug)) {
    return {
      tier: "unstable" as const,
      label: "Automation under review",
    };
  }

  return {
    tier: "observe" as const,
    label: "Observed, verify closely",
  };
}

export async function loadSourceManifest(): Promise<SourceManifestEntry[]> {
  const manifestPath = path.join(process.cwd(), "data", "source-manifest.json");
  const payload = JSON.parse(await readFile(manifestPath, "utf-8"));

  if (!Array.isArray(payload)) {
    return [];
  }

  return payload
    .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === "object"))
    .map((entry) => ({
      slug: typeof entry.slug === "string" ? entry.slug.trim() : "",
      name: typeof entry.name === "string" ? entry.name.trim() : "",
      organizationName:
        typeof entry.organizationName === "string" ? entry.organizationName.trim() : "",
      description: typeof entry.description === "string" ? entry.description.trim() : "",
      rootUrl: typeof entry.rootUrl === "string" ? entry.rootUrl.trim() : "",
      category: typeof entry.category === "string" ? entry.category.trim() : "other",
      adapterType: typeof entry.adapterType === "string" ? entry.adapterType.trim() : "generic-html",
      sourceType: typeof entry.sourceType === "string" ? entry.sourceType.trim() : "official-website",
      automationMode:
        typeof entry.automationMode === "string" ? entry.automationMode.trim() : "html",
      language: typeof entry.language === "string" ? entry.language.trim() : "en",
      trustTier: typeof entry.trustTier === "string" ? entry.trustTier.trim() : "official",
      timezone:
        typeof entry.timezone === "string" ? entry.timezone.trim() : "Asia/Kuala_Lumpur",
      cadence: typeof entry.cadence === "string" ? entry.cadence.trim() : "daily",
      isActive: entry.isActive !== false,
      isPublic: entry.isPublic !== false,
      includeKeywords: normalizeStringList(entry.includeKeywords),
      excludeKeywords: normalizeStringList(entry.excludeKeywords),
      seedUrls: normalizeStringList(entry.seedUrls),
      detailPatterns: normalizeStringList(entry.detailPatterns),
      reviewMode: normalizeReviewMode(entry.reviewMode),
    }))
    .filter((entry) => entry.slug && entry.name && entry.rootUrl);
}
