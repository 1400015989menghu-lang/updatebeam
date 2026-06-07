"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useState, useTransition } from "react";

import { DocumentUploadForm } from "@/components/finance/document-upload-form";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  classifyCustomerDeliveryError,
  classifyFinanceError,
} from "@/lib/finance/error-categorization";

type Citation = {
  label: string;
  href: string;
  summary: string;
  meta?: {
    kind?: "document" | "review" | "contacts" | "settings";
    status?: string | null;
    counterparty?: string | null;
    amount?: string | null;
    riskLevel?: string | null;
    updatedAt?: string | null;
    deliveryStatus?: string | null;
    sentCount?: number | null;
    error?: string | null;
    targetSqlObject?: string | null;
    documentType?: string | null;
    partyContactId?: string | null;
    syncDecision?: string | null;
    sqlDocNo?: string | null;
    syncJobStatus?: string | null;
    httpStatus?: number | null;
    errorLabel?: string | null;
  };
};

type CitationMeta = NonNullable<Citation["meta"]>;
type CitationOverride = Partial<Omit<Citation, "meta">> & {
  meta?: Partial<CitationMeta>;
};

type CitationKind = "document" | "review" | "contacts" | "settings" | "other";

type FinanceAiSession = {
  id: string;
  title: string | null;
  updatedAt: string;
};

type FinanceAiMessage = {
  id: string;
  role: string;
  content: string;
  createdAt: string;
  title?: string | null;
  citations: Citation[];
};

type FinanceWorkbenchDocument = {
  id: string;
  sourceFileName: string;
  documentType: string;
  status: string;
  updatedAt: string;
  confidenceScore: number | null;
  counterpartyCode: string | null;
  counterpartyName: string | null;
  customerConfirmationStatus: string | null;
  customerConfirmationSentCount: number;
  customerConfirmationLastSentAt: string | null;
  customerConfirmationLastDeliveryStatus: string | null;
};

type FinanceFocusedDocument = FinanceWorkbenchDocument & {
  currentStep: string;
  resolvedSqlObjectType: string | null;
  riskLevel: string | null;
  syncDecision: string | null;
};

type FinanceAiQueryClientProps = {
  workspaceSlug: string;
  sessions: FinanceAiSession[];
  selectedSessionId: string | null;
  focusedDocumentId: string | null;
  focusedDocument: FinanceFocusedDocument | null;
  recentDocuments: FinanceWorkbenchDocument[];
  contactOptions: Array<{
    id: string;
    code: string;
    name: string;
    contactType: string;
  }>;
  policySummary: {
    normalRequiresAccountantConfirmation: boolean;
    highRiskRequiresConfirmation: boolean;
    highRiskConfirmationMode: "ACCOUNTANT_ONLY" | "ACCOUNTANT_OR_CUSTOMER";
    highAmountThreshold: number;
    lowConfidenceThreshold: number;
  };
  queueSummary: {
    pendingBusinessCount: number;
    pendingInternalCount: number;
    pendingCustomerCount: number;
    syncedCount: number;
    failedCount: number;
  };
  returnTo?: string | null;
  returnLabel?: string | null;
  initialMessages: FinanceAiMessage[];
};

type BadgeTone = "soft" | "info" | "warn" | "ok" | "danger" | "accent";

const BADGE_TONE_CLASS: Record<BadgeTone, string> = {
  soft: "bg-secondary text-muted-foreground",
  info: "bg-info-soft text-info",
  warn: "bg-warn-soft text-warn",
  ok: "bg-ok-soft text-ok",
  danger: "bg-danger-soft text-danger",
  accent: "bg-accent text-accent-foreground",
};

function Badge({
  tone = "soft",
  children,
}: {
  tone?: BadgeTone;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold",
        BADGE_TONE_CLASS[tone],
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {children}
    </span>
  );
}

const DOCUMENT_STATUS_META: Record<string, { label: string; tone: BadgeTone }> =
  {
    UPLOADED: { label: "Uploaded", tone: "soft" },
    EXTRACTING: { label: "Extracting", tone: "info" },
    DRAFT: { label: "Draft", tone: "soft" },
    REQUIRES_BUSINESS_CONFIRMATION: {
      label: "Pending business assignment",
      tone: "warn",
    },
    PENDING_INTERNAL_REVIEW: {
      label: "Pending accountant confirmation",
      tone: "warn",
    },
    PENDING_CUSTOMER_CONFIRMATION: {
      label: "Awaiting customer reply",
      tone: "info",
    },
    APPROVED: { label: "Approved", tone: "accent" },
    SYNCING: { label: "Syncing", tone: "info" },
    SYNCED: { label: "Synced", tone: "ok" },
    SYNC_FAILED: { label: "Sync failed", tone: "danger" },
    REJECTED: { label: "Rejected", tone: "danger" },
  };

function humanize(value: string | null | undefined) {
  if (!value) {
    return "—";
  }
  const lower = value.toLowerCase().replace(/_/g, " ");
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

function statusMeta(status: string | null | undefined) {
  if (!status) {
    return { label: "—", tone: "soft" as BadgeTone };
  }
  return (
    DOCUMENT_STATUS_META[status] || {
      label: humanize(status),
      tone: "soft" as BadgeTone,
    }
  );
}

function syncDecisionLabel(value: string | null | undefined) {
  switch (value) {
    case "AUTO_SYNC":
      return "Auto-sync enabled";
    case "REQUIRES_ACCOUNTANT_CONFIRMATION":
      return "Requires accountant confirmation";
    case "REQUIRES_ACCOUNTANT_OR_CUSTOMER_CONFIRMATION":
      return "Requires accountant or customer confirmation";
    default:
      return humanize(value);
  }
}

function riskLevelLabel(value: string | null | undefined) {
  if (value && value.toUpperCase().includes("HIGH")) {
    return "High risk";
  }
  return "Normal";
}

function formatDate(value: string) {
  return value.slice(0, 16).replace("T", " ");
}

function documentTypeLabel(value: string) {
  return value === "PURCHASE_INVOICE" ? "Purchase invoice" : "Sales invoice";
}

function deliveryStatusLabel(value: string | null, sentCount: number) {
  if (!sentCount) {
    return "Not sent";
  }

  return humanize(value || "sent");
}

function confidencePctLabel(score: number | null) {
  if (score === null || score === undefined) {
    return "—";
  }
  return `${Math.round(score <= 1 ? score * 100 : score)}%`;
}

function buildSessionHref(
  workspaceSlug: string,
  sessionId: string,
  returnTo?: string | null,
  returnLabel?: string | null,
) {
  const params = new URLSearchParams();
  params.set("session", sessionId);
  if (returnTo) {
    params.set("returnTo", returnTo);
  }
  if (returnLabel) {
    params.set("returnLabel", returnLabel);
  }

  return `/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance/ai?${params.toString()}`;
}

function detectCitationKind(href: string): CitationKind {
  if (href.includes("/finance/documents/")) {
    return "document";
  }

  if (href.includes("/finance/reviews")) {
    return "review";
  }

  if (href.includes("/finance/contacts")) {
    return "contacts";
  }

  if (href.includes("/settings")) {
    return "settings";
  }

  return "other";
}

function resolveCitationKind(citation: Citation): CitationKind {
  return citation.meta?.kind || detectCitationKind(citation.href);
}

function extractDocumentIdFromHref(href: string) {
  const match = href.match(/\/finance\/documents\/([^/?#]+)/);
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

function buildFocusHref(
  workspaceSlug: string,
  documentId: string,
  selectedSessionId: string | null,
  returnTo?: string | null,
  returnLabel?: string | null,
) {
  const params = new URLSearchParams();
  params.set("focusDocument", documentId);
  if (selectedSessionId) {
    params.set("session", selectedSessionId);
  }
  if (returnTo) {
    params.set("returnTo", returnTo);
  }
  if (returnLabel) {
    params.set("returnLabel", returnLabel);
  }

  return `/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance/ai?${params.toString()}`;
}

function buildSyncJobsHref(workspaceSlug: string, documentId?: string | null) {
  const base = `/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance/sync-jobs`;

  if (!documentId) {
    return base;
  }

  return `${base}?documentId=${encodeURIComponent(documentId)}`;
}

function buildContactHref(
  workspaceSlug: string,
  documentType?: string | null,
  partyContactId?: string | null,
  returnTo?: string | null,
  returnLabel?: string | null,
) {
  const query = new URLSearchParams();
  if (returnTo) {
    query.set("returnTo", returnTo);
  }
  if (returnLabel) {
    query.set("returnLabel", returnLabel);
  }

  if (partyContactId) {
    const base = `/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance/contacts/${encodeURIComponent(partyContactId)}`;
    const suffix = query.toString();
    return suffix ? `${base}?${suffix}` : base;
  }

  const source = documentType === "PURCHASE_INVOICE" ? "supplier" : "customer";
  query.set("source", source);
  return `/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance/contacts?${query.toString()}`;
}

function buildWorkspaceSettingsHref(
  workspaceSlug: string,
  anchor?: string,
  returnTo?: string | null,
  returnLabel?: string | null,
) {
  const query = new URLSearchParams();
  if (returnTo) {
    query.set("returnTo", returnTo);
  }
  if (returnLabel) {
    query.set("returnLabel", returnLabel);
  }

  const base = `/app/workspaces/${encodeURIComponent(workspaceSlug)}/settings`;
  const suffix = query.toString();
  return `${base}${suffix ? `?${suffix}` : ""}${anchor ? `#${anchor}` : ""}`;
}

function buildReviewQueueHref(workspaceSlug: string, tab: string) {
  return `/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance/reviews?tab=${encodeURIComponent(tab)}`;
}

function buildDocumentSectionHref(
  href: string,
  sectionId: string,
  issue?: string,
) {
  const query = issue ? `?issue=${encodeURIComponent(issue)}` : "";
  return `${href}${query}#${sectionId}`;
}

type ErrorResolution = {
  actionLabel: string;
  description: string;
  href: string;
};

function resolveDocumentErrorResolution(input: {
  workspaceSlug: string;
  documentType?: string | null;
  partyContactId?: string | null;
  errorLabel?: string | null;
  status?: string | null;
  documentHref: string;
  syncJobsHref: string;
  returnTo?: string | null;
  returnLabel?: string | null;
}) {
  switch (input.errorLabel) {
    case "未配置客商邮箱":
      return {
        actionLabel: "Add contact email",
        description:
          "This contact has no email on file. Add the email field, then come back and resend the confirmation.",
        href: buildContactHref(
          input.workspaceSlug,
          input.documentType,
          input.partyContactId,
          input.returnTo,
          input.returnLabel,
        ),
      } satisfies ErrorResolution;
    case "客户邮箱无效":
      return {
        actionLabel: "Fix contact email",
        description:
          "The current email address is invalid. Correct the contact email, then come back and resend the confirmation.",
        href: buildContactHref(
          input.workspaceSlug,
          input.documentType,
          input.partyContactId,
          input.returnTo,
          input.returnLabel,
        ),
      } satisfies ErrorResolution;
    case "未配置邮件服务":
      return {
        actionLabel: "Check workspace settings",
        description:
          "This workspace has no email service configured yet. Check settings, then come back and resend the confirmation.",
        href: buildWorkspaceSettingsHref(
          input.workspaceSlug,
          "finance-sql-settings",
          input.returnTo,
          input.returnLabel,
        ),
      } satisfies ErrorResolution;
    case "邮件服务发送失败":
      return {
        actionLabel: "Check workspace settings",
        description:
          "The email service call failed. Check the workspace configuration or service status, then resend the confirmation.",
        href: buildWorkspaceSettingsHref(
          input.workspaceSlug,
          "finance-sql-settings",
          input.returnTo,
          input.returnLabel,
        ),
      } satisfies ErrorResolution;
    case "未选择客商":
      return {
        actionLabel: "Confirm business assignment",
        description:
          "This document has no customer or supplier selected yet. Confirm the business assignment, then re-sync to SQL.",
        href: buildDocumentSectionHref(
          input.documentHref,
          "finance-document-header",
          "missing_counterparty",
        ),
      } satisfies ErrorResolution;
    case "未配置 SQL 连接":
      return {
        actionLabel: "Check SQL settings",
        description:
          "This workspace has no usable SQL connection yet. Add the connection details in settings, then re-sync.",
        href: buildWorkspaceSettingsHref(
          input.workspaceSlug,
          "finance-sql-settings",
        ),
      } satisfies ErrorResolution;
    case "票据行缺少科目":
      return {
        actionLabel: "Add account code",
        description:
          "A line is missing its account code. Open the document and fill it in, then re-sync to SQL.",
        href: buildDocumentSectionHref(
          input.documentHref,
          "finance-line-items",
          "missing_account_code",
        ),
      } satisfies ErrorResolution;
    case "确认流程未完成":
      return {
        actionLabel: "Open confirmation queue",
        description:
          "This document hasn't completed the required confirmation steps. Finish confirmation in the queue, then re-sync to SQL.",
        href: buildReviewQueueHref(
          input.workspaceSlug,
          input.status === "PENDING_CUSTOMER_CONFIRMATION"
            ? "customer"
            : input.status === "PENDING_INTERNAL_REVIEW"
              ? "internal"
              : "open",
        ),
      } satisfies ErrorResolution;
    case "未确认目标 SQL 对象":
      return {
        actionLabel: "Confirm target object",
        description:
          "The target SQL object isn't confirmed yet. Open the document, confirm the target, then re-sync.",
        href: buildDocumentSectionHref(
          input.documentHref,
          "finance-sync-decision",
          "sql_object_not_confirmed",
        ),
      } satisfies ErrorResolution;
    case "票据结构化数据缺失":
      return {
        actionLabel: "Check document details",
        description:
          "The document data is incomplete. Open the document and check the header and lines, then re-sync to SQL.",
        href: buildDocumentSectionHref(
          input.documentHref,
          "finance-document-header",
          "missing_document_data",
        ),
      } satisfies ErrorResolution;
    case "SQL 接口失败":
      return {
        actionLabel: "View sync history",
        description:
          "The SQL service call failed. Review this document's sync history and the error response, then retry or adjust the configuration.",
        href: input.syncJobsHref,
      } satisfies ErrorResolution;
    default:
      return input.errorLabel
        ? ({
            actionLabel: "View sync history",
            description:
              "This document has an unclassified issue. Review the sync history and document details to decide the next step.",
            href: input.syncJobsHref,
          } satisfies ErrorResolution)
        : null;
  }
}

function citationKindLabel(kind: CitationKind) {
  switch (kind) {
    case "document":
      return "Document";
    case "review":
      return "Confirmation queue";
    case "contacts":
      return "Master data";
    case "settings":
      return "Policy settings";
    default:
      return "Reference";
  }
}

function citationKey(citation: Citation) {
  return `${citation.href}::${citation.label}`;
}

function mergeCitation(citation: Citation, override?: CitationOverride): Citation {
  if (!override) {
    return citation;
  }

  return {
    ...citation,
    ...override,
    meta: override.meta ? { ...citation.meta, ...override.meta } : citation.meta,
  };
}

function mergeCitationOverride(
  current: CitationOverride | undefined,
  patch: CitationOverride,
): CitationOverride {
  return {
    ...current,
    ...patch,
    meta: patch.meta ? { ...current?.meta, ...patch.meta } : current?.meta,
  };
}

function focusStepForDocumentStatus(status: string | null | undefined) {
  switch (status) {
    case "UPLOADED":
      return "03";
    case "REQUIRES_BUSINESS_CONFIRMATION":
    case "PENDING_INTERNAL_REVIEW":
    case "PENDING_CUSTOMER_CONFIRMATION":
    case "APPROVED":
      return "04";
    case "SYNC_FAILED":
    case "SYNCED":
      return "05";
    default:
      return "03";
  }
}

type AiEvidenceActionsProps = {
  citation: Citation;
  kind: CitationKind;
  workspaceSlug: string;
  selectedSessionId: string | null;
  returnTo?: string | null;
  returnLabel?: string | null;
  contactOptions: Array<{
    id: string;
    code: string;
    name: string;
    contactType: string;
  }>;
  onCitationUpdate: (patch: CitationOverride) => void;
};

type EvidenceActionReceipt = {
  tone: "success" | "error";
  title: string;
  detail?: string | null;
  sqlDocNo?: string | null;
  customerEmail?: string | null;
  confirmationUrl?: string | null;
  syncJobsHref?: string | null;
  nextHref?: string | null;
  nextActionLabel?: string | null;
};

const outlineLinkClass =
  "inline-flex h-8 items-center rounded-md border border-input bg-card px-3 text-[13px] font-medium text-foreground transition hover:bg-muted";

function AiEvidenceActions({
  citation,
  kind,
  workspaceSlug,
  selectedSessionId,
  returnTo,
  returnLabel,
  contactOptions,
  onCitationUpdate,
}: AiEvidenceActionsProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<EvidenceActionReceipt | null>(null);
  const [partyContactId, setPartyContactId] = useState(
    citation.meta?.partyContactId || "",
  );
  const linkedDocumentId =
    kind === "document" ? extractDocumentIdFromHref(citation.href) : null;
  const focusHref =
    linkedDocumentId && kind === "document"
      ? buildFocusHref(
          workspaceSlug,
          linkedDocumentId,
          selectedSessionId,
          returnTo,
          returnLabel,
        )
      : null;
  const aiReturnHref = focusHref;
  const syncJobsHref =
    linkedDocumentId && kind === "document"
      ? buildSyncJobsHref(workspaceSlug, linkedDocumentId)
      : buildSyncJobsHref(workspaceSlug);
  const failedSyncJobsHref = `${syncJobsHref}${syncJobsHref.includes("?") ? "&" : "?"}status=failed`;
  const internalQueueHref = buildReviewQueueHref(workspaceSlug, "internal");
  const customerQueueHref = buildReviewQueueHref(workspaceSlug, "customer");
  const customerQueueNotSentHref = `${customerQueueHref}&delivery=not_sent`;
  const documentType = citation.meta?.documentType || null;
  const isPurchaseFlow = documentType === "PURCHASE_INVOICE";
  const counterpartyLabel = isPurchaseFlow ? "supplier" : "customer";
  const targetSqlObject =
    citation.meta?.targetSqlObject ||
    (isPurchaseFlow ? "SUPPLIERINVOICE" : "CUSTOMERINVOICE");
  const businessContactOptions = contactOptions.filter(
    (option) => option.contactType === (isPurchaseFlow ? "SUPPLIER" : "CUSTOMER"),
  );
  const documentErrorResolution =
    kind === "document"
      ? resolveDocumentErrorResolution({
          workspaceSlug,
          documentType,
          partyContactId: citation.meta?.partyContactId || null,
          errorLabel: citation.meta?.errorLabel || null,
          status: citation.meta?.status || null,
          documentHref: citation.href,
          syncJobsHref,
          returnTo: aiReturnHref,
          returnLabel: "Back to AI workbench",
        })
      : null;

  function runAction(action: () => Promise<void>) {
    setFeedback(null);
    setError(null);
    setReceipt(null);

    startTransition(async () => {
      try {
        await action();
        router.refresh();
      } catch (nextError) {
        setError(nextError instanceof Error ? nextError.message : "Action failed.");
      }
    });
  }

  function buildNowLabel() {
    return formatDate(new Date().toISOString());
  }

  async function sendCustomerConfirmation() {
    if (!linkedDocumentId) {
      throw new Error("Linked document not found.");
    }

    const response = await fetch(
      `/api/workspaces/${encodeURIComponent(workspaceSlug)}/finance/documents/${encodeURIComponent(linkedDocumentId)}/send-customer-confirmation`,
      {
        method: "POST",
      },
    );
    const payload = await response.json().catch(() => ({}));

    if (!response.ok) {
      const errorMessage =
        typeof payload.error === "string"
          ? payload.error
          : "Failed to send the customer confirmation email.";
      const classifiedError = classifyCustomerDeliveryError({
        message: errorMessage,
      });
      const resolution = resolveDocumentErrorResolution({
        workspaceSlug,
        documentType,
        partyContactId: citation.meta?.partyContactId || null,
        errorLabel: classifiedError.label,
        status: citation.meta?.status || null,
        documentHref: citation.href,
        syncJobsHref,
        returnTo: aiReturnHref,
        returnLabel: "Back to AI workbench",
      });

      setReceipt({
        tone: "error",
        title: "Customer confirmation email failed to send",
        detail: errorMessage,
        nextHref: resolution?.href || null,
        nextActionLabel: resolution?.actionLabel || null,
      });

      onCitationUpdate({
        summary: `Customer confirmation email failed: ${resolution?.actionLabel || "needs attention"}.`,
        meta: {
          deliveryStatus: "FAILED",
          error: errorMessage,
          errorLabel: classifiedError.label,
          updatedAt: buildNowLabel(),
        },
      });

      if (payload.refreshDocument) {
        router.refresh();
      }

      throw new Error(errorMessage);
    }

    setFeedback(
      typeof payload.task?.customerEmail === "string"
        ? `Confirmation email sent to ${payload.task.customerEmail}.`
        : "Confirmation email sent.",
    );
    setReceipt({
      tone: "success",
      title: "Customer confirmation email sent",
      detail:
        typeof payload.task?.customerEmail === "string"
          ? `Sent to ${payload.task.customerEmail}.`
          : "Waiting for the customer to open the confirmation link.",
      customerEmail:
        typeof payload.task?.customerEmail === "string"
          ? payload.task.customerEmail
          : null,
      confirmationUrl:
        typeof payload.task?.confirmationUrl === "string"
          ? payload.task.confirmationUrl
          : citation.href,
      nextHref: customerQueueHref,
      nextActionLabel: "Next: view awaiting customer reply",
    });
    onCitationUpdate({
      summary: "Confirmation email sent. Awaiting customer or accountant reply.",
      meta: {
        status: "PENDING_CUSTOMER_CONFIRMATION",
        deliveryStatus: "SENT",
        sentCount: (citation.meta?.sentCount || 0) + 1,
        updatedAt: buildNowLabel(),
        error: null,
        errorLabel: null,
      },
    });
  }

  async function confirmAsAccountant() {
    if (!linkedDocumentId) {
      throw new Error("Linked document not found.");
    }

    const response = await fetch(
      `/api/workspaces/${encodeURIComponent(workspaceSlug)}/finance/documents/${encodeURIComponent(linkedDocumentId)}/internal-confirmation`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ mode: "ACCOUNTANT" }),
      },
    );
    const payload = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        typeof payload.error === "string"
          ? payload.error
          : "Accountant confirmation failed.",
      );
    }

    if (payload.syncError) {
      const syncError = classifyFinanceError({
        message: String(payload.syncError),
      });

      setFeedback(
        "Accountant confirmed, but the automatic SQL sync failed.",
      );
      setReceipt({
        tone: "error",
        title: "Accountant confirmed, but the automatic sync failed",
        detail:
          "Open sync jobs to review the failure and retry.",
        syncJobsHref: failedSyncJobsHref,
        nextHref: failedSyncJobsHref,
        nextActionLabel: "Next: handle failed sync first",
      });
      onCitationUpdate({
        summary: "Accountant confirmed, but the automatic SQL sync failed.",
        meta: {
          status: "SYNC_FAILED",
          updatedAt: buildNowLabel(),
          error: String(payload.syncError),
          errorLabel: syncError.label,
          syncJobStatus: "FAILED",
        },
      });
      return;
    }

    setFeedback(
      typeof payload.syncResult?.sqlDocNo === "string"
        ? `Accountant confirmed and synced to SQL. Document no ${payload.syncResult.sqlDocNo}.`
        : "Accountant confirmed and synced to SQL automatically.",
    );
    setReceipt({
      tone: "success",
      title: "Accountant confirmed and synced",
      detail: "You can view this document's latest SQL result.",
      sqlDocNo:
        typeof payload.syncResult?.sqlDocNo === "string"
          ? payload.syncResult.sqlDocNo
          : null,
      syncJobsHref,
      nextHref: syncJobsHref,
      nextActionLabel: "Next: view SQL result",
    });
    onCitationUpdate({
      summary:
        typeof payload.syncResult?.sqlDocNo === "string"
          ? `Accountant confirmed and synced to SQL. Document no ${payload.syncResult.sqlDocNo}.`
          : "Accountant confirmed and synced to SQL.",
      meta: {
        status: "SYNCED",
        updatedAt: buildNowLabel(),
        error: null,
        errorLabel: null,
        sqlDocNo:
          typeof payload.syncResult?.sqlDocNo === "string"
            ? payload.syncResult.sqlDocNo
            : citation.meta?.sqlDocNo || null,
        syncJobStatus: "SUCCEEDED",
      },
    });
  }

  async function confirmBusiness() {
    if (!linkedDocumentId) {
      throw new Error("Linked document not found.");
    }

    if (!documentType) {
      throw new Error("Document type is missing; can't confirm the business assignment.");
    }

    if (!partyContactId) {
      throw new Error(`Select a ${counterpartyLabel} first.`);
    }

    const selectedContact =
      businessContactOptions.find((option) => option.id === partyContactId) || null;

    const response = await fetch(
      `/api/workspaces/${encodeURIComponent(workspaceSlug)}/finance/documents/${encodeURIComponent(linkedDocumentId)}/business-confirmation`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          resolvedSqlObjectType: targetSqlObject,
          businessDirection: isPurchaseFlow
            ? "PURCHASE_PAYABLE"
            : "SALES_RECEIVABLE",
          counterpartyRole: isPurchaseFlow ? "SUPPLIER" : "CUSTOMER",
          partyContactId,
        }),
      },
    );
    const payload = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        typeof payload.error === "string"
          ? payload.error
          : "Failed to confirm the business assignment.",
      );
    }

    const counterpartyText = selectedContact
      ? `${selectedContact.code} — ${selectedContact.name}`
      : citation.meta?.counterparty || null;

    if (payload.autoSyncResult?.sqlDocNo) {
      setFeedback(
        `Business assignment confirmed and synced to SQL. Document no ${payload.autoSyncResult.sqlDocNo}.`,
      );
      setReceipt({
        tone: "success",
        title: "Business assignment confirmed and synced",
        detail: "This document was posted to SQL directly.",
        sqlDocNo: payload.autoSyncResult.sqlDocNo,
        syncJobsHref,
        nextHref: syncJobsHref,
        nextActionLabel: "Next: view SQL result",
      });
      onCitationUpdate({
        summary: `Business assignment confirmed and synced to SQL. Document no ${payload.autoSyncResult.sqlDocNo}.`,
        meta: {
          status: "SYNCED",
          targetSqlObject,
          counterparty: counterpartyText,
          partyContactId,
          updatedAt: buildNowLabel(),
          error: null,
          errorLabel: null,
          sqlDocNo: payload.autoSyncResult.sqlDocNo,
          syncJobStatus: "SUCCEEDED",
        },
      });
      return;
    }

    if (payload.assessment?.syncDecision === "REQUIRES_ACCOUNTANT_CONFIRMATION") {
      setFeedback("Business assignment confirmed. Now pending accountant confirmation.");
      setReceipt({
        tone: "success",
        title: "Business assignment confirmed",
        detail: "The document is now pending accountant confirmation.",
        nextHref: internalQueueHref,
        nextActionLabel: "Next: go to accountant queue",
      });
      onCitationUpdate({
        summary: "Business assignment confirmed. Pending accountant confirmation.",
        meta: {
          status: "PENDING_INTERNAL_REVIEW",
          targetSqlObject,
          syncDecision: "REQUIRES_ACCOUNTANT_CONFIRMATION",
          counterparty: counterpartyText,
          partyContactId,
          updatedAt: buildNowLabel(),
          error: null,
          errorLabel: null,
        },
      });
      return;
    }

    if (
      payload.assessment?.syncDecision ===
      "REQUIRES_ACCOUNTANT_OR_CUSTOMER_CONFIRMATION"
    ) {
      setFeedback("Business assignment confirmed. Now in the customer / accountant confirmation flow.");
      setReceipt({
        tone: "success",
        title: "Business assignment confirmed",
        detail: "The document is in the customer / accountant confirmation flow.",
        nextHref: customerQueueHref,
        nextActionLabel: "Next: go to customer queue",
      });
      onCitationUpdate({
        summary: "Business assignment confirmed. Move to customer or accountant confirmation.",
        meta: {
          status: "PENDING_INTERNAL_REVIEW",
          targetSqlObject,
          syncDecision: "REQUIRES_ACCOUNTANT_OR_CUSTOMER_CONFIRMATION",
          counterparty: counterpartyText,
          partyContactId,
          updatedAt: buildNowLabel(),
          error: null,
          errorLabel: null,
        },
      });
      return;
    }

    setFeedback("Business assignment confirmed.");
    setReceipt({
      tone: "success",
      title: "Business assignment confirmed",
      detail: "You can continue with the next confirmation or sync action.",
    });
    onCitationUpdate({
      summary: "Business assignment confirmed.",
      meta: {
        targetSqlObject,
        counterparty: counterpartyText,
        partyContactId,
        updatedAt: buildNowLabel(),
        error: null,
        errorLabel: null,
      },
    });
  }

  async function requestCustomerConfirmation() {
    if (!linkedDocumentId) {
      throw new Error("Linked document not found.");
    }

    const response = await fetch(
      `/api/workspaces/${encodeURIComponent(workspaceSlug)}/finance/documents/${encodeURIComponent(linkedDocumentId)}/request-customer-confirmation`,
      {
        method: "POST",
      },
    );
    const payload = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        typeof payload.error === "string"
          ? payload.error
          : "Failed to move to customer confirmation.",
      );
    }

    setFeedback(
      typeof payload.task?.confirmationUrl === "string"
        ? "Moved to the customer confirmation queue and generated an external link."
        : "Moved to the customer confirmation queue.",
    );
    setReceipt({
      tone: "success",
      title: "Moved to customer confirmation queue",
      detail:
        typeof payload.task?.confirmationUrl === "string"
          ? "An external confirmation link is ready to copy or open."
          : "The document is now in the customer confirmation flow.",
      confirmationUrl:
        typeof payload.task?.confirmationUrl === "string"
          ? payload.task.confirmationUrl
          : null,
      nextHref: customerQueueNotSentHref,
      nextActionLabel: "Next: go to awaiting-send queue",
    });
    onCitationUpdate({
      summary:
        typeof payload.task?.confirmationUrl === "string"
          ? "Moved to the customer confirmation queue and generated an external link."
          : "Moved to the customer confirmation queue.",
      meta: {
        status: "PENDING_CUSTOMER_CONFIRMATION",
        deliveryStatus: "NOT_SENT",
        sentCount: 0,
        updatedAt: buildNowLabel(),
        error: null,
        errorLabel: null,
      },
    });
  }

  async function syncToSql() {
    if (!linkedDocumentId) {
      throw new Error("Linked document not found.");
    }

    const response = await fetch(
      `/api/workspaces/${encodeURIComponent(workspaceSlug)}/finance/documents/${encodeURIComponent(linkedDocumentId)}/sync-sql`,
      {
        method: "POST",
      },
    );
    const payload = await response.json().catch(() => ({}));

    if (!response.ok) {
      const errorMessage =
        typeof payload.error === "string" ? payload.error : "Failed to sync to SQL.";
      const classifiedError = classifyFinanceError({
        message: errorMessage,
      });

      setReceipt({
        tone: "error",
        title: "Sync to SQL failed",
        detail: errorMessage,
        syncJobsHref: failedSyncJobsHref,
        nextHref: failedSyncJobsHref,
        nextActionLabel: "Next: handle failed sync first",
      });

      onCitationUpdate({
        summary: "Sync to SQL failed. Needs attention.",
        meta: {
          status: "SYNC_FAILED",
          updatedAt: buildNowLabel(),
          error: errorMessage,
          errorLabel: classifiedError.label,
          syncJobStatus: "FAILED",
        },
      });

      throw new Error(errorMessage);
    }

    setFeedback(
      typeof payload.result?.sqlDocNo === "string"
        ? `Synced to SQL. Document no ${payload.result.sqlDocNo}.`
        : "Synced to SQL.",
    );
    setReceipt({
      tone: "success",
      title: "Synced to SQL",
      detail: "You can view this document's latest SQL result.",
      sqlDocNo:
        typeof payload.result?.sqlDocNo === "string"
          ? payload.result.sqlDocNo
          : null,
      syncJobsHref,
      nextHref: syncJobsHref,
      nextActionLabel: "Next: view SQL result",
    });
    onCitationUpdate({
      summary:
        typeof payload.result?.sqlDocNo === "string"
          ? `Synced to SQL. Document no ${payload.result.sqlDocNo}.`
          : "Synced to SQL.",
      meta: {
        status: "SYNCED",
        updatedAt: buildNowLabel(),
        error: null,
        errorLabel: null,
        sqlDocNo:
          typeof payload.result?.sqlDocNo === "string"
            ? payload.result.sqlDocNo
            : citation.meta?.sqlDocNo || null,
        syncJobStatus: "SUCCEEDED",
      },
    });
  }

  return (
    <div className="mt-3 space-y-2">
      {kind === "document" &&
      linkedDocumentId &&
      citation.meta?.status === "REQUIRES_BUSINESS_CONFIRMATION" &&
      documentType ? (
        <div className="space-y-2 rounded-md border border-border bg-card p-2.5">
          <select
            value={partyContactId}
            onChange={(event) => setPartyContactId(event.target.value)}
            disabled={isPending}
            className="h-9 w-full rounded-md border border-input bg-card px-2 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20"
          >
            <option value="">
              Select {counterpartyLabel}
            </option>
            {businessContactOptions.map((option) => (
              <option key={option.id} value={option.id}>
                {option.code} — {option.name}
              </option>
            ))}
          </select>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => runAction(confirmBusiness)}
            disabled={isPending}
          >
            Confirm business assignment
          </Button>
        </div>
      ) : null}
      {kind === "document" && documentErrorResolution ? (
        <div className="rounded-md border border-warn/40 bg-warn-soft px-3 py-2.5">
          <div className="text-[11px] font-semibold uppercase tracking-[0.04em] text-warn">
            Suggested fix
          </div>
          <div className="mt-1 text-sm leading-6 text-warn">
            {documentErrorResolution.description}
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            <Link
              href={documentErrorResolution.href}
              className="inline-flex h-8 items-center rounded-md border border-warn/50 bg-card px-3 text-[13px] font-medium text-warn"
            >
              {documentErrorResolution.actionLabel}
            </Link>
            {citation.meta?.status === "PENDING_CUSTOMER_CONFIRMATION" ? (
              <Link
                href={citation.href}
                className="inline-flex h-8 items-center rounded-md border border-warn/50 bg-card px-3 text-[13px] font-medium text-warn"
              >
                Back to document
              </Link>
            ) : null}
          </div>
        </div>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Link href={citation.href} className={outlineLinkClass}>
          Open
        </Link>
        {focusHref ? (
          <Link href={focusHref} className={outlineLinkClass}>
            Focus in workbench
          </Link>
        ) : null}
        {kind === "review" ? (
          <Link href={citation.href} className={outlineLinkClass}>
            Enter queue
          </Link>
        ) : null}
        {kind === "contacts" ? (
          <Link href={citation.href} className={outlineLinkClass}>
            View master data
          </Link>
        ) : null}
        {kind === "settings" ? (
          <Link href={citation.href} className={outlineLinkClass}>
            View policy
          </Link>
        ) : null}
        {kind === "document" &&
        (citation.meta?.syncJobStatus ||
          citation.meta?.sqlDocNo ||
          citation.meta?.status === "SYNC_FAILED" ||
          citation.meta?.status === "SYNCED" ||
          citation.meta?.status === "APPROVED") ? (
          <Link href={syncJobsHref} className={outlineLinkClass}>
            Open sync jobs
          </Link>
        ) : null}
        {kind === "document" &&
        linkedDocumentId &&
        citation.meta?.status === "PENDING_CUSTOMER_CONFIRMATION" ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => runAction(sendCustomerConfirmation)}
            disabled={isPending}
          >
            {citation.meta?.sentCount ? "Resend confirmation email" : "Send confirmation email"}
          </Button>
        ) : null}
        {kind === "document" &&
        linkedDocumentId &&
        citation.meta?.status === "PENDING_INTERNAL_REVIEW" ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => runAction(confirmAsAccountant)}
            disabled={isPending}
          >
            Accountant confirm
          </Button>
        ) : null}
        {kind === "document" &&
        linkedDocumentId &&
        citation.meta?.status === "PENDING_INTERNAL_REVIEW" &&
        citation.meta?.syncDecision ===
          "REQUIRES_ACCOUNTANT_OR_CUSTOMER_CONFIRMATION" ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => runAction(requestCustomerConfirmation)}
            disabled={isPending}
          >
            Move to customer confirmation
          </Button>
        ) : null}
        {kind === "document" &&
        linkedDocumentId &&
        citation.meta?.status === "APPROVED" ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => runAction(syncToSql)}
            disabled={isPending}
          >
            Sync to SQL
          </Button>
        ) : null}
      </div>
      {receipt ? (
        <div
          className={cn(
            "rounded-md border px-3 py-2 text-xs",
            receipt.tone === "success"
              ? "border-ok/40 bg-ok-soft text-ok"
              : "border-danger/40 bg-danger-soft text-danger",
          )}
        >
          <div className="text-[13px] font-semibold">{receipt.title}</div>
          {receipt.detail ? <div className="mt-1">{receipt.detail}</div> : null}
          {receipt.customerEmail ? (
            <div className="mt-1">Recipient: {receipt.customerEmail}</div>
          ) : null}
          {receipt.sqlDocNo ? (
            <div className="mt-1 tabular-nums">SQL document no: {receipt.sqlDocNo}</div>
          ) : null}
          <div className="mt-2 flex flex-wrap gap-2">
            {receipt.confirmationUrl ? (
              <a
                href={receipt.confirmationUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-7 items-center rounded-md border border-current/30 bg-card px-2.5 font-medium"
              >
                Open confirmation page
              </a>
            ) : null}
            {receipt.syncJobsHref ? (
              <Link
                href={receipt.syncJobsHref}
                className="inline-flex h-7 items-center rounded-md border border-current/30 bg-card px-2.5 font-medium"
              >
                View SQL result
              </Link>
            ) : null}
            {receipt.nextHref && receipt.nextActionLabel ? (
              <Link
                href={receipt.nextHref}
                className="inline-flex h-7 items-center rounded-md border border-current/30 bg-card px-2.5 font-medium"
              >
                {receipt.nextActionLabel}
              </Link>
            ) : null}
            {receipt.tone === "success" && returnTo ? (
              <Link
                href={returnTo}
                className="inline-flex h-7 items-center rounded-md border border-current/30 bg-card px-2.5 font-medium"
              >
                {returnLabel || "Back"}
              </Link>
            ) : null}
            <Link
              href={citation.href}
              className="inline-flex h-7 items-center rounded-md border border-current/30 bg-card px-2.5 font-medium"
            >
              Open details
            </Link>
          </div>
        </div>
      ) : null}
      {feedback ? <div className="text-xs text-ok">{feedback}</div> : null}
      {error ? <div className="text-xs text-danger">{error}</div> : null}
    </div>
  );
}

export function FinanceAiQueryClient({
  workspaceSlug,
  sessions,
  selectedSessionId,
  focusedDocumentId,
  focusedDocument,
  recentDocuments,
  contactOptions,
  policySummary,
  queueSummary,
  returnTo,
  returnLabel,
  initialMessages,
}: FinanceAiQueryClientProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();
  const sessionKey = selectedSessionId || "new-session";
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [messageState, setMessageState] = useState({
    key: sessionKey,
    messages: initialMessages,
  });
  const [citationOverrideState, setCitationOverrideState] = useState<{
    key: string;
    overrides: Record<string, CitationOverride>;
  }>({
    key: sessionKey,
    overrides: {},
  });
  const messages =
    messageState.key === sessionKey ? messageState.messages : initialMessages;
  const citationOverrides =
    citationOverrideState.key === sessionKey
      ? citationOverrideState.overrides
      : {};

  const latestAssistantMessage =
    [...messages].reverse().find((message) => message.role === "ASSISTANT") ||
    null;
  const latestCitations = (latestAssistantMessage?.citations || []).map((citation) =>
    mergeCitation(citation, citationOverrides[citationKey(citation)]),
  );
  const presetQuestions = [
    "Which high-risk documents are still unconfirmed?",
    "Which documents awaiting customer reply haven't been emailed yet?",
    "Which customer confirmation emails failed to send?",
    "Which purchase invoices failed to sync this week?",
    "What is the current auto-sync policy?",
  ] as const;
  const financeHomeFocusStep = focusStepForDocumentStatus(focusedDocument?.status);
  const financeHomeHref = `/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance?focusStep=${financeHomeFocusStep}#finance-process-overview`;
  const returnToQuery = returnTo
    ? `&${new URLSearchParams({
        returnTo,
        returnLabel: returnLabel || "Back",
      }).toString()}`
    : "";

  function runQuery(nextQuery: string) {
    setError(null);

    startTransition(async () => {
      const response = await fetch(
        `/api/workspaces/${encodeURIComponent(workspaceSlug)}/finance/ai/chat`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            query: nextQuery,
            sessionId: selectedSessionId || undefined,
          }),
        },
      );
      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(
          typeof payload.error === "string"
            ? payload.error
            : "Finance AI query failed.",
        );
        return;
      }

      const nextSessionId =
        typeof payload.session?.id === "string" ? payload.session.id : null;
      const nextMessages: FinanceAiMessage[] = [
        {
          id: String(payload.userMessage?.id || `user-${Date.now()}`),
          role: "USER",
          content: String(payload.userMessage?.content || nextQuery),
          createdAt: String(
            payload.userMessage?.createdAt || new Date().toISOString(),
          ),
          citations: [],
        },
        {
          id: String(payload.assistantMessage?.id || `assistant-${Date.now()}`),
          role: "ASSISTANT",
          title:
            typeof payload.assistantMessage?.title === "string"
              ? payload.assistantMessage.title
              : null,
          content: String(payload.assistantMessage?.content || ""),
          createdAt: String(
            payload.assistantMessage?.createdAt || new Date().toISOString(),
          ),
          citations: Array.isArray(payload.assistantMessage?.citations)
            ? (payload.assistantMessage.citations as Citation[])
            : [],
        },
      ];

      setMessageState((current) => {
        const currentMessages =
          current.key === sessionKey ? current.messages : initialMessages;
        return {
          key: sessionKey,
          messages: [...currentMessages, ...nextMessages],
        };
      });
      setQuery("");

      const nextHref =
        nextSessionId && pathname
          ? `${pathname}?session=${encodeURIComponent(nextSessionId)}${returnToQuery}`
          : null;

      if (nextHref) {
        router.push(nextHref);
      }

      router.refresh();
    });
  }

  function submit() {
    if (!query.trim()) {
      setError("Type a more specific finance question.");
      return;
    }

    const nextQuery = query.trim();
    runQuery(nextQuery);
  }

  const cardClass = "rounded-lg border border-border bg-card shadow-sm";
  const newChatHref = `/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance/ai${returnTo ? `?${new URLSearchParams({ returnTo, returnLabel: returnLabel || "Back" }).toString()}` : ""}`;

  return (
    <section className="grid gap-5 xl:grid-cols-[260px_1fr_320px]">
      {/* LEFT: sessions + recent docs */}
      <article className={cn(cardClass, "p-5")}>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-foreground">Sessions</h2>
          <Link
            href={newChatHref}
            className="text-[13px] font-medium text-primary hover:underline"
          >
            New chat
          </Link>
        </div>
        <div className="mt-3 space-y-2">
          {sessions.length ? (
            sessions.map((session) => (
              <Link
                key={session.id}
                href={buildSessionHref(
                  workspaceSlug,
                  session.id,
                  returnTo,
                  returnLabel,
                )}
                className={cn(
                  "block rounded-md border px-3 py-2.5 transition",
                  selectedSessionId === session.id
                    ? "border-accent-border bg-accent"
                    : "border-border bg-muted/40 hover:bg-muted",
                )}
              >
                <div
                  className={cn(
                    "text-[13px] font-medium",
                    selectedSessionId === session.id
                      ? "text-accent-foreground"
                      : "text-foreground",
                  )}
                >
                  {session.title || "Untitled finance chat"}
                </div>
                <div className="mt-0.5 text-[12px] tabular-nums text-muted-foreground">
                  {formatDate(session.updatedAt)}
                </div>
              </Link>
            ))
          ) : (
            <div className="rounded-md border border-dashed border-border bg-muted/40 px-4 py-8 text-center text-sm text-muted-foreground">
              No saved finance chats yet.
            </div>
          )}
        </div>

        <div className="mt-5">
          <h3 className="text-[12px] font-semibold uppercase tracking-[0.04em] text-muted-foreground">
            Recent documents
          </h3>
          <div className="mt-3 space-y-2">
            {recentDocuments.length ? (
              recentDocuments.map((document) => {
                const meta = statusMeta(document.status);
                return (
                  <Link
                    key={document.id}
                    href={buildFocusHref(
                      workspaceSlug,
                      document.id,
                      selectedSessionId,
                      returnTo,
                      returnLabel,
                    )}
                    className={cn(
                      "block rounded-md border px-3 py-2.5 transition",
                      focusedDocumentId === document.id
                        ? "border-accent-border bg-accent-soft"
                        : "border-border bg-muted/40 hover:bg-muted",
                    )}
                  >
                    <div className="truncate text-[13px] font-medium text-foreground">
                      {document.sourceFileName}
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      <span className="text-[12px] text-muted-foreground">
                        {documentTypeLabel(document.documentType)}
                      </span>
                      <Badge tone={meta.tone}>{meta.label}</Badge>
                    </div>
                    <div className="mt-1 text-[12px] text-muted-foreground">
                      {document.counterpartyCode && document.counterpartyName
                        ? `${document.counterpartyCode} — ${document.counterpartyName}`
                        : "Counterparty not matched"}
                    </div>
                  </Link>
                );
              })
            ) : (
              <div className="rounded-md border border-dashed border-border bg-muted/40 px-4 py-6 text-center text-sm text-muted-foreground">
                No documents uploaded yet.
              </div>
            )}
          </div>
        </div>
      </article>

      {/* CENTER: upload + KPIs + chat */}
      <article className={cn(cardClass, "p-5")}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-foreground">
              AI workbench
            </h2>
            <p className="mt-1 text-[13px] text-muted-foreground">
              Upload, confirm, and query your finance data in one place.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {returnTo ? (
              <Link
                href={returnTo}
                className="inline-flex h-9 items-center rounded-md border border-input bg-card px-3 text-[13px] font-medium text-foreground transition hover:bg-muted"
              >
                {returnLabel || "Back"}
              </Link>
            ) : null}
            <Link
              href={financeHomeHref}
              className="inline-flex h-9 items-center rounded-md border border-input bg-card px-3 text-[13px] font-medium text-foreground transition hover:bg-muted"
            >
              Back to launchpad
            </Link>
          </div>
        </div>

        <div className="mt-4">
          <DocumentUploadForm
            workspaceSlug={workspaceSlug}
            autoExtract
            redirectPath={`/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance/ai${(() => {
              const params = new URLSearchParams();
              if (selectedSessionId) {
                params.set("session", selectedSessionId);
              }
              if (returnTo) {
                params.set("returnTo", returnTo);
              }
              if (returnLabel) {
                params.set("returnLabel", returnLabel);
              }
              const suffix = params.toString();
              return suffix ? `?${suffix}` : "";
            })()}`}
            title="Upload a sales or purchase document"
            description="Uploading runs AI extraction immediately and brings the latest document back to this workbench. You can then ask about its status, review risks, or open the document to finish customer or accountant confirmation."
            submitLabel="Upload and extract"
          />
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-5">
          {[
            { label: "Pending business", value: queueSummary.pendingBusinessCount },
            { label: "Pending accountant", value: queueSummary.pendingInternalCount },
            { label: "Awaiting customer", value: queueSummary.pendingCustomerCount },
            { label: "Synced", value: queueSummary.syncedCount },
            { label: "Sync failed", value: queueSummary.failedCount },
          ].map((kpi) => (
            <div
              key={kpi.label}
              className="rounded-md border border-border bg-muted/40 px-3 py-2.5"
            >
              <div className="text-[12px] leading-snug text-muted-foreground">
                {kpi.label}
              </div>
              <div className="mt-1 text-lg font-semibold tabular-nums text-foreground">
                {kpi.value}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4 rounded-md border border-border bg-muted/40 p-4 text-sm leading-6 text-muted-foreground">
          <div className="text-[12px] font-semibold uppercase tracking-[0.04em] text-muted-foreground">
            Current policy
          </div>
          <div className="mt-1.5 text-foreground">
            Normal documents:{" "}
            {policySummary.normalRequiresAccountantConfirmation
              ? "require accountant confirmation before sync"
              : "auto-sync"}
            . High-risk documents:{" "}
            {!policySummary.highRiskRequiresConfirmation
              ? "auto-sync"
              : policySummary.highRiskConfirmationMode === "ACCOUNTANT_ONLY"
                ? "require accountant confirmation"
                : "require accountant or customer confirmation"}
            . High-amount threshold RM{" "}
            <span className="tabular-nums">
              {policySummary.highAmountThreshold.toLocaleString("en-MY", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </span>
            , low-confidence threshold{" "}
            <span className="tabular-nums">
              {policySummary.lowConfidenceThreshold.toFixed(2)}
            </span>
            .
          </div>
        </div>

        <div className="mt-4 rounded-md border border-border bg-muted/40 p-4 text-sm leading-6 text-muted-foreground">
          Ask things like:
          <ul className="mt-2 space-y-1.5 text-foreground">
            <li>Which purchase invoices failed SQL sync this week?</li>
            <li>Has customer C-001 already been pulled from SQL into this workspace?</li>
            <li>What is the latest status of receivable document IV-001?</li>
            <li>Which documents have failed customer confirmation email delivery?</li>
          </ul>
          <div className="mt-3 flex flex-wrap gap-2">
            {presetQuestions.map((item) => (
              <Button
                key={item}
                type="button"
                variant="outline"
                onClick={() => {
                  setQuery(item);
                  runQuery(item);
                }}
                disabled={isPending}
                className="h-auto rounded-md px-3 py-1.5 text-xs"
              >
                {item}
              </Button>
            ))}
          </div>
        </div>

        <div className="mt-5 space-y-3">
          <div className="max-h-[560px] space-y-3 overflow-auto rounded-md border border-border bg-muted/40 p-4">
            {messages.length ? (
              messages.map((message) => (
                <div
                  key={message.id}
                  className={cn(
                    "max-w-[85%] rounded-md px-3.5 py-2.5 text-sm",
                    message.role === "USER"
                      ? "ml-auto border border-accent-border bg-accent text-accent-foreground"
                      : "mr-auto border border-border bg-card text-foreground",
                  )}
                >
                  <div className="text-[11px] font-semibold uppercase tracking-[0.04em] text-muted-foreground">
                    {message.role === "USER" ? "You" : "Assistant"}
                  </div>
                  {message.title ? (
                    <div className="mt-1.5 text-[13px] font-semibold">
                      {message.title}
                    </div>
                  ) : null}
                  <div className="mt-1.5 whitespace-pre-wrap leading-6">
                    {message.content}
                  </div>
                </div>
              ))
            ) : (
              <div className="rounded-md border border-dashed border-border bg-card px-4 py-10 text-center text-sm text-muted-foreground">
                Ask a question to start. The assistant reads your documents, parties, balances, and sync status — it cannot change records or post to your accounting system.
              </div>
            )}
          </div>

          <div className="space-y-3 rounded-md border border-border bg-card p-4">
            <Textarea
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Ask about a document, party, balance, or sync status…"
              className="min-h-24"
            />
            <div className="flex items-center justify-between gap-3">
              {error ? (
                <p className="text-sm text-danger">{error}</p>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Answers cite the documents and master data they draw on.
                </p>
              )}
              <Button type="button" onClick={submit} disabled={isPending}>
                {isPending ? "Working…" : "Send"}
              </Button>
            </div>
          </div>
        </div>
      </article>

      {/* RIGHT: current doc + evidence */}
      <article className={cn(cardClass, "p-5")}>
        <h2 className="text-sm font-semibold text-foreground">
          Confirmation checkpoint
        </h2>
        <div className="mt-3">
          {focusedDocument ? (
            <div className="rounded-md border border-border bg-muted/40 p-4">
              <div className="truncate text-[13px] font-semibold text-foreground">
                {focusedDocument.sourceFileName}
              </div>
              <div className="mt-2">
                <Badge tone={statusMeta(focusedDocument.status).tone}>
                  {statusMeta(focusedDocument.status).label}
                </Badge>
              </div>
              <dl className="mt-3 space-y-2 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Type</dt>
                  <dd className="font-medium text-foreground">
                    {documentTypeLabel(focusedDocument.documentType)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Counterparty</dt>
                  <dd className="truncate text-right font-medium text-foreground">
                    {focusedDocument.counterpartyCode && focusedDocument.counterpartyName
                      ? `${focusedDocument.counterpartyCode} — ${focusedDocument.counterpartyName}`
                      : "Not matched"}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Target SQL object</dt>
                  <dd className="font-medium text-foreground">
                    {focusedDocument.resolvedSqlObjectType
                      ? humanize(focusedDocument.resolvedSqlObjectType)
                      : "—"}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Risk level</dt>
                  <dd>
                    <Badge
                      tone={
                        riskLevelLabel(focusedDocument.riskLevel) === "High risk"
                          ? "danger"
                          : "ok"
                      }
                    >
                      {riskLevelLabel(focusedDocument.riskLevel)}
                    </Badge>
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Sync decision</dt>
                  <dd className="text-right font-medium text-foreground">
                    {syncDecisionLabel(focusedDocument.syncDecision)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">AI confidence</dt>
                  <dd className="font-medium tabular-nums text-foreground">
                    {confidencePctLabel(focusedDocument.confidenceScore)}
                  </dd>
                </div>
                {focusedDocument.customerConfirmationStatus ? (
                  <>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-muted-foreground">Customer confirmation</dt>
                      <dd className="font-medium text-foreground">
                        {humanize(focusedDocument.customerConfirmationStatus)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-muted-foreground">Email delivery</dt>
                      <dd className="font-medium text-foreground">
                        {deliveryStatusLabel(
                          focusedDocument.customerConfirmationLastDeliveryStatus,
                          focusedDocument.customerConfirmationSentCount,
                        )}
                      </dd>
                    </div>
                  </>
                ) : null}
              </dl>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link
                  href={`/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance/documents/${encodeURIComponent(focusedDocument.id)}`}
                  className={outlineLinkClass}
                >
                  Open document
                </Link>
                <Link
                  href={`/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance/reviews`}
                  className={outlineLinkClass}
                >
                  Open confirmation queue
                </Link>
              </div>
            </div>
          ) : (
            <div className="rounded-md border border-dashed border-border bg-muted/40 px-4 py-8 text-center text-sm text-muted-foreground">
              Upload a document and the current confirmation checkpoint and sync decision will appear here.
            </div>
          )}
        </div>

        <h2 className="mt-5 text-sm font-semibold text-foreground">
          Evidence trail
        </h2>
        <div className="mt-3 space-y-3">
          {latestCitations.length ? (
            latestCitations.map((citation) => {
              const kind = resolveCitationKind(citation);
              const statusChip = citation.meta?.status
                ? statusMeta(citation.meta.status)
                : null;

              return (
                <div
                  key={`${citation.href}-${citation.label}`}
                  className="rounded-md border border-border bg-muted/40 px-4 py-3"
                >
                  <div className="text-[11px] font-semibold uppercase tracking-[0.04em] text-muted-foreground">
                    {citationKindLabel(kind)}
                  </div>
                  <div className="mt-1 text-[13px] font-medium text-foreground">
                    {citation.label}
                  </div>
                  <div className="mt-1.5 text-sm leading-6 text-muted-foreground">
                    {citation.summary}
                  </div>
                  {citation.meta ? (
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      {statusChip ? (
                        <Badge tone={statusChip.tone}>{statusChip.label}</Badge>
                      ) : null}
                      {citation.meta.riskLevel ? (
                        <Badge
                          tone={
                            riskLevelLabel(citation.meta.riskLevel) === "High risk"
                              ? "danger"
                              : "ok"
                          }
                        >
                          {riskLevelLabel(citation.meta.riskLevel)}
                        </Badge>
                      ) : null}
                      {citation.meta.counterparty ? (
                        <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[12px] text-muted-foreground">
                          {citation.meta.counterparty}
                        </span>
                      ) : null}
                      {citation.meta.amount ? (
                        <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[12px] tabular-nums text-muted-foreground">
                          {citation.meta.amount}
                        </span>
                      ) : null}
                      {citation.meta.deliveryStatus ? (
                        <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[12px] text-muted-foreground">
                          Email: {humanize(citation.meta.deliveryStatus)}
                        </span>
                      ) : null}
                      {citation.meta.sqlDocNo ? (
                        <span className="rounded-full bg-ok-soft px-2.5 py-0.5 text-[12px] font-medium tabular-nums text-ok">
                          SQL no: {citation.meta.sqlDocNo}
                        </span>
                      ) : null}
                      {citation.meta.sentCount !== null &&
                      citation.meta.sentCount !== undefined ? (
                        <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[12px] tabular-nums text-muted-foreground">
                          Sent {citation.meta.sentCount}×
                        </span>
                      ) : null}
                      {citation.meta.targetSqlObject ? (
                        <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[12px] text-muted-foreground">
                          {humanize(citation.meta.targetSqlObject)}
                        </span>
                      ) : null}
                      {citation.meta.errorLabel ? (
                        <span className="rounded-full bg-danger-soft px-2.5 py-0.5 text-[12px] font-medium text-danger">
                          Needs attention
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                  <AiEvidenceActions
                    citation={citation}
                    kind={kind}
                    workspaceSlug={workspaceSlug}
                    selectedSessionId={selectedSessionId}
                    returnTo={returnTo}
                    returnLabel={returnLabel}
                    contactOptions={contactOptions}
                    onCitationUpdate={(patch) =>
                      setCitationOverrideState((current) => {
                        const currentOverrides =
                          current.key === sessionKey ? current.overrides : {};
                        return {
                          key: sessionKey,
                          overrides: {
                            ...currentOverrides,
                            [citationKey(citation)]: mergeCitationOverride(
                              currentOverrides[citationKey(citation)],
                              patch,
                            ),
                          },
                        };
                      })
                    }
                  />
                </div>
              );
            })
          ) : (
            <div className="rounded-md border border-dashed border-border bg-muted/40 px-4 py-8 text-center text-sm text-muted-foreground">
              No evidence to show yet.
            </div>
          )}
        </div>
      </article>
    </section>
  );
}
