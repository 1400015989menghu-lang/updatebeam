import { z } from "zod";

export const SOURCE_CATEGORY_OPTIONS = [
  { value: "government", label: "Government" },
  { value: "tax", label: "Tax" },
  { value: "regulatory", label: "Regulatory" },
  { value: "other", label: "Other" },
] as const;

export const TRACKED_SOURCE_ADAPTER_OPTIONS = [
  { value: "generic-html", label: "Generic HTML" },
  { value: "manual", label: "Manual review" },
  { value: "rss", label: "RSS / Atom" },
  { value: "hasil", label: "HASiL adapter" },
] as const;

export const TRACKED_SOURCE_AUTOMATION_OPTIONS = [
  { value: "html", label: "HTML crawl" },
  { value: "rss", label: "RSS / Atom" },
  { value: "manual", label: "Manual review" },
] as const;

export const TRACKED_SOURCE_SOURCE_TYPE_OPTIONS = [
  { value: "official-website", label: "Official website" },
  { value: "official-legislation", label: "Legislation portal" },
  { value: "official-portal", label: "Official portal" },
  { value: "professional-body", label: "Professional body" },
  { value: "software-vendor", label: "Software vendor" },
  { value: "competitor-firm", label: "Competitor commentary" },
  { value: "social-channel", label: "Social channel" },
  { value: "video-channel", label: "Video channel" },
] as const;

export const FEEDBACK_TYPE_OPTIONS = [
  { value: "general", label: "General feedback" },
  { value: "feature-request", label: "Feature request" },
  { value: "source-gap", label: "Missing source or coverage gap" },
  { value: "quality-issue", label: "Digest quality issue" },
] as const;

export const SOURCE_STATUS_OPTIONS = [
  { value: "new", label: "New" },
  { value: "reviewing", label: "Reviewing" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "implemented", label: "Implemented" },
] as const;

export const FEEDBACK_STATUS_OPTIONS = [
  { value: "new", label: "New" },
  { value: "reviewing", label: "Reviewing" },
  { value: "resolved", label: "Resolved" },
  { value: "dismissed", label: "Dismissed" },
] as const;

export const REVIEW_QUEUE_STATUS_OPTIONS = [
  { value: "open", label: "Open" },
  { value: "reviewing", label: "Reviewing" },
  { value: "resolved", label: "Resolved" },
  { value: "dismissed", label: "Dismissed" },
] as const;

export const REVIEW_DECISION_OPTIONS = [
  { value: "start_review", label: "Start review" },
  { value: "no_update", label: "Mark no update" },
  { value: "approve_publish", label: "Approve and publish" },
  { value: "dismiss", label: "Dismiss" },
] as const;

export const SOURCE_CATEGORY_LABELS = Object.fromEntries(
  SOURCE_CATEGORY_OPTIONS.map((item) => [item.value, item.label]),
) as Record<string, string>;

export const TRACKED_SOURCE_ADAPTER_LABELS = Object.fromEntries(
  TRACKED_SOURCE_ADAPTER_OPTIONS.map((item) => [item.value, item.label]),
) as Record<string, string>;

export const TRACKED_SOURCE_AUTOMATION_LABELS = Object.fromEntries(
  TRACKED_SOURCE_AUTOMATION_OPTIONS.map((item) => [item.value, item.label]),
) as Record<string, string>;

export const TRACKED_SOURCE_SOURCE_TYPE_LABELS = Object.fromEntries(
  TRACKED_SOURCE_SOURCE_TYPE_OPTIONS.map((item) => [item.value, item.label]),
) as Record<string, string>;

export const FEEDBACK_TYPE_LABELS = Object.fromEntries(
  FEEDBACK_TYPE_OPTIONS.map((item) => [item.value, item.label]),
) as Record<string, string>;

export const SOURCE_STATUS_LABELS = Object.fromEntries(
  SOURCE_STATUS_OPTIONS.map((item) => [item.value, item.label]),
) as Record<string, string>;

export const FEEDBACK_STATUS_LABELS = Object.fromEntries(
  FEEDBACK_STATUS_OPTIONS.map((item) => [item.value, item.label]),
) as Record<string, string>;

export const REVIEW_QUEUE_STATUS_LABELS = Object.fromEntries(
  REVIEW_QUEUE_STATUS_OPTIONS.map((item) => [item.value, item.label]),
) as Record<string, string>;

export const REVIEW_DECISION_LABELS = Object.fromEntries(
  REVIEW_DECISION_OPTIONS.map((item) => [item.value, item.label]),
) as Record<string, string>;

export const SEND_MINUTE_OPTIONS = [0, 15, 30, 45] as const;
export const DEFAULT_SUBSCRIBER_TIMEZONE = "Asia/Kuala_Lumpur";
export const DEFAULT_SEND_HOUR = 8;
export const DEFAULT_SEND_MINUTE = 0;

const sendMinuteSchema = z.union(
  SEND_MINUTE_OPTIONS.map((value) => z.literal(value)) as [
    z.ZodLiteral<0>,
    z.ZodLiteral<15>,
    z.ZodLiteral<30>,
    z.ZodLiteral<45>,
  ],
);

export const subscribeSchema = z.object({
  email: z.string().trim().email().max(320),
  sourceIds: z.array(z.string().trim().min(1)).min(1).max(20),
  timezone: z.string().trim().min(3).max(120).default(DEFAULT_SUBSCRIBER_TIMEZONE),
  preferredSendHour: z.number().int().min(0).max(23).default(DEFAULT_SEND_HOUR),
  preferredSendMinute: sendMinuteSchema.default(DEFAULT_SEND_MINUTE),
});

export const unsubscribeSchema = z.object({
  token: z.string().trim().min(12),
});

export const manageLookupSchema = z.object({
  token: z.string().trim().min(12),
});

export const manageSubscriptionSchema = z.object({
  token: z.string().trim().min(12),
  sourceIds: z.array(z.string().trim().min(1)).min(1).max(20),
  timezone: z.string().trim().min(3).max(120),
  preferredSendHour: z.number().int().min(0).max(23),
  preferredSendMinute: sendMinuteSchema,
});

export const sourceSubmissionSchema = z.object({
  siteName: z.string().trim().min(2).max(120),
  siteUrl: z.string().trim().url().max(500),
  description: z.string().trim().min(10).max(2000),
  contactEmail: z.string().trim().email().max(320).optional().or(z.literal("")),
  requestedCategory: z.enum(["government", "tax", "regulatory", "other"]).optional(),
});

export const feedbackSubmissionSchema = z.object({
  type: z.enum(["general", "feature-request", "source-gap", "quality-issue"]).default("general"),
  message: z.string().trim().min(10).max(2000),
  email: z.string().trim().email().max(320).optional().or(z.literal("")),
  page: z.string().trim().max(500).optional().or(z.literal("")),
});

export const trackedSourceCreateSchema = z.object({
  slug: z.string().trim().min(2).max(80).regex(/^[a-z0-9-]+$/),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).optional().or(z.literal("")),
  rootUrl: z.string().trim().url().max(500),
  category: z.enum(["government", "tax", "regulatory", "other"]),
  adapterType: z.enum(["hasil", "generic-html", "rss", "manual"]),
  timezone: z.string().trim().min(3).max(120).default("Asia/Kuala_Lumpur"),
  isActive: z.boolean().default(true),
  isPublic: z.boolean().default(true),
});

export const sourceSubmissionReviewSchema = z.object({
  status: z.enum(["new", "reviewing", "approved", "rejected", "implemented"]),
  reviewNotes: z.string().trim().max(2000).optional().or(z.literal("")),
  trackedSourceId: z.string().trim().optional().or(z.literal("")),
});

export const trackedSourceFromSubmissionSchema = z.object({
  slug: z.string().trim().min(2).max(80).regex(/^[a-z0-9-]+$/),
  adapterType: z.enum(["hasil", "generic-html", "rss", "manual"]),
  timezone: z.string().trim().min(3).max(120).default("Asia/Kuala_Lumpur"),
  reviewNotes: z.string().trim().max(2000).optional().or(z.literal("")),
});

export const trackedSourceUpdateSchema = z.object({
  name: z.string().trim().min(2).max(120),
  organizationName: z.string().trim().max(120).optional().or(z.literal("")),
  description: z.string().trim().max(1000).optional().or(z.literal("")),
  rootUrl: z.string().trim().url().max(500),
  category: z.enum(["government", "tax", "regulatory", "other"]),
  adapterType: z.enum(["hasil", "generic-html", "rss", "manual"]),
  sourceType: z.enum([
    "official-website",
    "official-legislation",
    "official-portal",
    "professional-body",
    "software-vendor",
    "competitor-firm",
    "social-channel",
    "video-channel",
  ]),
  automationMode: z.enum(["html", "rss", "manual"]),
  timezone: z.string().trim().min(3).max(120),
  cadence: z.string().trim().min(2).max(60),
  isActive: z.boolean().default(false),
  isPublic: z.boolean().default(false),
  seedUrls: z.array(z.string().trim().url().max(1000)).max(20).default([]),
  includeKeywords: z.array(z.string().trim().min(1).max(120)).max(40).default([]),
});

export const trackedSourceRunSchema = z.object({
  dryRun: z.boolean().default(true),
  confirmPersist: z.boolean().default(false),
  targetDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
  maxListPages: z.number().int().min(1).max(10).default(2),
  maxDetailPages: z.number().int().min(1).max(20).default(4),
  timeoutSeconds: z.number().int().min(10).max(180).default(60),
}).superRefine((value, ctx) => {
  if (!value.dryRun && !value.confirmPersist) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Explicit confirmation is required before running a persisted source crawl.",
      path: ["confirmPersist"],
    });
  }
});

export const feedbackReviewSchema = z.object({
  status: z.enum(["new", "reviewing", "resolved", "dismissed"]),
  adminNotes: z.string().trim().max(2000).optional().or(z.literal("")),
});

export const reviewQueueStatusSchema = z.enum(["open", "reviewing", "resolved", "dismissed"]);

export const manualReviewCaptureFieldSchema = z.object({
  key: z.string().trim().min(1).max(80),
  label: z.string().trim().min(1).max(120),
  required: z.boolean().default(false),
  helpText: z.string().trim().max(300).optional().or(z.literal("")),
});

export const manualReviewConfigSchema = z.object({
  digestEnabled: z.boolean().default(false),
  summary: z.string().trim().min(1).max(500),
  rationale: z.string().trim().min(1).max(2000),
  recommendedActions: z.array(z.string().trim().min(1).max(300)).max(10).default([]),
  captureFields: z.array(manualReviewCaptureFieldSchema).max(12).default([]),
  unblockConditions: z.array(z.string().trim().min(1).max(300)).max(10).default([]),
});

export const reviewQueueFilterSchema = z.object({
  status: reviewQueueStatusSchema.optional(),
  sourceSlug: z.string().trim().max(120).optional().or(z.literal("")),
  targetDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
});

export const reviewDecisionSchema = z.object({
  reviewItemId: z.string().trim().min(1),
  sourceId: z.string().trim().optional().or(z.literal("")),
  sourceSlug: z.string().trim().optional().or(z.literal("")),
  targetDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
  decision: z.enum(["start_review", "no_update", "approve_publish", "dismiss"]),
  title: z.string().trim().max(200).optional().or(z.literal("")),
  sourceUrl: z.string().trim().url().max(1000).optional().or(z.literal("")),
  publishedDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
  summary: z.string().trim().max(2000).optional().or(z.literal("")),
  bodyText: z.string().trim().max(20000).optional().or(z.literal("")),
  label: z.string().trim().max(120).optional().or(z.literal("")),
  reviewerNotes: z.string().trim().max(2000).optional().or(z.literal("")),
}).superRefine((value, ctx) => {
  if (value.decision !== "approve_publish") {
    return;
  }

  if (!value.title) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Title is required when approving a manual update.",
      path: ["title"],
    });
  }
  if (!value.sourceUrl) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Original link is required when approving a manual update.",
      path: ["sourceUrl"],
    });
  }
  if (!value.publishedDate) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Published date is required when approving a manual update.",
      path: ["publishedDate"],
    });
  }
  if (!value.summary) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Summary is required when approving a manual update.",
      path: ["summary"],
    });
  }
});

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function createSecureToken(): string {
  const bytes = new Uint8Array(24);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (value) => value.toString(16).padStart(2, "0")).join("");
}

export function appBaseUrl(): string {
  return (
    process.env.APP_URL?.trim()
    || process.env.NEXT_PUBLIC_APP_URL?.trim()
    || "http://localhost:3000"
  ).replace(/\/+$/, "");
}

export function buildConfirmUrl(token: string): string {
  return `${appBaseUrl()}/subscribe/confirm?token=${encodeURIComponent(token)}`;
}

export function buildUnsubscribeUrl(token: string): string {
  return `${appBaseUrl()}/unsubscribe?token=${encodeURIComponent(token)}`;
}

export function buildManageUrl(token: string): string {
  return `${appBaseUrl()}/manage?token=${encodeURIComponent(token)}`;
}

export type MailProvider = "stub" | "resend" | "postmark";

export function resolveMailDeliveryMode() {
  return (process.env.MAIL_DELIVERY_MODE || "").trim().toLowerCase() || "live";
}

export function resolveMailProvider(): MailProvider {
  const provider = (process.env.MAIL_PROVIDER || "resend").trim().toLowerCase();

  if (provider === "stub" || provider === "resend" || provider === "postmark") {
    return provider;
  }

  throw new Error(`Unsupported MAIL_PROVIDER: ${provider}`);
}

export function isMailProviderConfigured(provider = resolveMailProvider()) {
  switch (provider) {
    case "stub":
      return true;
    case "resend":
      return Boolean(process.env.RESEND_API_KEY);
    case "postmark":
      return Boolean(process.env.POSTMARK_SERVER_TOKEN);
    default:
      return false;
  }
}

export async function sendTransactionalEmail(input: {
  to: string | string[];
  subject: string;
  text: string;
  html?: string;
}) {
  const provider = resolveMailProvider();
  const deliveryMode = resolveMailDeliveryMode();
  const fromEmail = process.env.MAIL_FROM || "briefing@updates.updatebeam.com";
  const fromName = process.env.MAIL_FROM_NAME || "UpdateBeam";
  const recipients = Array.isArray(input.to) ? input.to : [input.to];

  if (deliveryMode === "stub") {
    return {
      id: `stub_${Date.now()}`,
      object: "email",
      provider,
      deliveryMode: "stub",
      from: `${fromName} <${fromEmail}>`,
      to: recipients,
      subject: input.subject,
      createdAt: new Date().toISOString(),
    };
  }

  if (provider === "resend") {
    const apiKey = process.env.RESEND_API_KEY;

    if (!apiKey) {
      throw new Error("RESEND_API_KEY is missing.");
    }

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: `${fromName} <${fromEmail}>`,
        to: recipients,
        subject: input.subject,
        text: input.text,
        html: input.html,
      }),
    });

    if (!response.ok) {
      const details = await response.text();
      throw new Error(
        `Resend request failed with HTTP ${response.status}: ${details}`,
      );
    }

    const payload = await response.json();
    return {
      provider: "resend",
      id: payload?.id ?? null,
      raw: payload,
    };
  }

  if (provider === "postmark") {
    const serverToken = process.env.POSTMARK_SERVER_TOKEN;
    const messageStream = process.env.POSTMARK_MESSAGE_STREAM || "outbound";

    if (!serverToken) {
      throw new Error("POSTMARK_SERVER_TOKEN is missing.");
    }

    const response = await fetch("https://api.postmarkapp.com/email", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "X-Postmark-Server-Token": serverToken,
      },
      body: JSON.stringify({
        From: `${fromName} <${fromEmail}>`,
        To: recipients.join(","),
        Subject: input.subject,
        TextBody: input.text,
        HtmlBody: input.html,
        MessageStream: messageStream,
      }),
    });

    if (!response.ok) {
      const details = await response.text();
      throw new Error(
        `Postmark request failed with HTTP ${response.status}: ${details}`,
      );
    }

    const payload = await response.json();
    return {
      provider: "postmark",
      id: payload?.MessageID ?? null,
      raw: payload,
    };
  }

  throw new Error(`Unsupported mail provider: ${provider}`);
}

export const sendResendEmail = sendTransactionalEmail;

export async function sendSubscriptionConfirmationEmail(input: {
  email: string;
  sourceNames: string[];
  token: string;
  timezone: string;
  preferredSendHour: number;
  preferredSendMinute: number;
}) {
  const confirmUrl = buildConfirmUrl(input.token);
  const unsubscribeHint = "If you did not request this, you can safely ignore this email.";
  const sourceList = input.sourceNames.map((source) => `- ${source}`).join("\n");
  const scheduleLine = `Preferred delivery time: ${formatSendTime(input.preferredSendHour, input.preferredSendMinute)} (${input.timezone}).`;
  const text = [
    "Confirm your UpdateBeam subscription",
    "",
    "You're almost done. Confirm your email to start receiving one daily monitoring digest for:",
    sourceList,
    "",
    scheduleLine,
    "",
    "What happens after confirmation:",
    "- Your selected sources are combined into one email",
    "- You can change sources or delivery time later from a secure manage link",
    "",
    `Confirm subscription: ${confirmUrl}`,
    "",
    unsubscribeHint,
  ].join("\n");

  const html = `
    <div style="font-family:Arial,sans-serif;line-height:1.6;color:#111827">
      <h2 style="margin-bottom:8px">Confirm your UpdateBeam subscription</h2>
      <p>You're almost done. Confirm your email to start receiving one daily monitoring digest for:</p>
      <ul>${input.sourceNames.map((source) => `<li>${source}</li>`).join("")}</ul>
      <p>${scheduleLine}</p>
      <div style="margin:16px 0;padding:16px;border:1px solid #e5e7eb;border-radius:16px;background:#f8fafc">
        <p style="margin:0 0 8px;font-weight:600;color:#0f172a">What happens after confirmation</p>
        <ul style="margin:0;padding-left:18px">
          <li>Your selected sources are combined into one daily email</li>
          <li>You can change sources or delivery time later from a secure manage link</li>
        </ul>
      </div>
      <p><a href="${confirmUrl}" style="display:inline-block;padding:12px 18px;background:#1d4ed8;color:#fff;text-decoration:none;border-radius:999px">Confirm subscription</a></p>
      <p style="color:#6b7280">${unsubscribeHint}</p>
    </div>
  `;

  return sendTransactionalEmail({
    to: input.email,
    subject: "Confirm your UpdateBeam subscription",
    text,
    html,
  });
}

export function sourceGroupLabel(category: string): string {
  return SOURCE_CATEGORY_LABELS[category] || "Other";
}

export function truncateText(value: string | null | undefined, max = 180): string {
  const text = (value || "").trim();
  if (!text) {
    return "";
  }
  if (text.length <= max) {
    return text;
  }
  return `${text.slice(0, max - 1).trimEnd()}…`;
}

export function formatSendTime(hour: number, minute: number): string {
  const normalizedHour = Math.max(0, Math.min(23, hour));
  const normalizedMinute = Math.max(0, Math.min(59, minute));
  return `${String(normalizedHour).padStart(2, "0")}:${String(normalizedMinute).padStart(2, "0")}`;
}
