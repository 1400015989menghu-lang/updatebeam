"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { classifyCustomerDeliveryError } from "@/lib/finance/error-categorization";

type CustomerOption = {
  id: string;
  code: string;
  name: string;
  taxNo: string | null;
};

type LatestSyncResultShape = {
  documentStatus?: string | null;
  sqlDocNo?: string | null;
  latestJob?: {
    id?: string | null;
    status?: string | null;
    lastErrorMessage?: string | null;
    createdAt?: string | null;
    finishedAt?: string | null;
  } | null;
  latestLog?: {
    httpStatus?: number | null;
    resultStatus?: string | null;
    errorCategory?: string | null;
    requestPayload?: unknown;
    responsePayload?: unknown;
  } | null;
} | null;

type DocumentLineState = {
  seq: number;
  itemCode: string;
  description: string;
  qty: string;
  unitPrice: string;
  amount: string;
  taxCode: string;
  taxRateText: string;
  accountCode: string;
};

type DocumentDetailClientProps = {
  workspaceSlug: string;
  documentId: string;
  documentType: string;
  fileUrl: string;
  sourceFileName: string;
  documentStatus: string;
  businessConfirmationStatus: string;
  header: {
    partyContactId: string;
    docNo: string;
    docDate: string;
    currencyCode: string;
    description: string;
    subtotalAmount: string;
    taxAmount: string;
    totalAmount: string;
    resolvedSqlObjectType: string;
    riskLevel: string;
    syncDecision: string;
    syncDecisionPolicySnapshot: Record<string, unknown>;
    accountantConfirmedAt: string;
    customerConfirmedAt: string;
  };
  extraction: {
    confidenceScore: number | null;
    riskFlags: string[];
    persistedRiskFlags: string[];
    structuredJson: unknown;
  } | null;
  counterparties: CustomerOption[];
  lineItems: DocumentLineState[];
  customerConfirmationTask: {
    status: string;
    customerEmail: string | null;
    sentCount: number;
    lastSentAt: string;
    lastDeliveryStatus: string | null;
    lastDeliveryError: string | null;
    decision: string | null;
    comment: string | null;
    decidedAt: string;
    confirmationUrl: string;
  } | null;
  latestSyncResult: unknown;
  detailIssue?: string | null;
  returnTo?: string | null;
  returnLabel?: string | null;
};

type DetailIssue =
  | "missing_counterparty"
  | "missing_account_code"
  | "sql_object_not_confirmed"
  | "missing_document_data";

type CustomerDeliveryErrorResolution = {
  actionLabel: string;
  description: string;
  href: string;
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

function statusMeta(status: string) {
  return (
    DOCUMENT_STATUS_META[status] || {
      label: humanize(status),
      tone: "soft" as BadgeTone,
    }
  );
}

function humanize(value: string) {
  if (!value) {
    return "";
  }
  const lower = value.toLowerCase().replace(/_/g, " ");
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

function syncDecisionLabel(value: string) {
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

function riskLevelLabel(value: string) {
  if (!value) {
    return "Normal";
  }
  if (value.toUpperCase().includes("HIGH")) {
    return "High risk";
  }
  return "Normal";
}

function businessConfirmationLabel(value: string) {
  switch (value) {
    case "CONFIRMED":
      return "Confirmed";
    case "PENDING":
      return "Pending";
    case "REJECTED":
      return "Rejected";
    default:
      return humanize(value);
  }
}

function customerTaskStatusTone(status: string): BadgeTone {
  switch (status) {
    case "CONFIRMED":
    case "APPROVED":
      return "ok";
    case "REJECTED":
    case "FAILED":
      return "danger";
    case "PENDING":
    case "SENT":
      return "info";
    default:
      return "soft";
  }
}

const PROGRESS_STEPS = [
  { key: "uploaded", title: "Uploaded", desc: "File received" },
  { key: "extracted", title: "Extracted", desc: "Fields captured" },
  { key: "assignment", title: "Business assignment", desc: "Party & direction" },
  { key: "confirmation", title: "Confirmation", desc: "Accountant / customer" },
  { key: "synced", title: "Synced", desc: "Posted to SQL" },
] as const;

function progressStateForStatus(status: string): {
  activeIndex: number;
  failed: boolean;
} {
  switch (status) {
    case "UPLOADED":
      return { activeIndex: 1, failed: false };
    case "EXTRACTING":
      return { activeIndex: 1, failed: false };
    case "DRAFT":
      return { activeIndex: 2, failed: false };
    case "REQUIRES_BUSINESS_CONFIRMATION":
      return { activeIndex: 2, failed: false };
    case "PENDING_INTERNAL_REVIEW":
    case "PENDING_CUSTOMER_CONFIRMATION":
      return { activeIndex: 3, failed: false };
    case "APPROVED":
      return { activeIndex: 4, failed: false };
    case "SYNCING":
      return { activeIndex: 4, failed: false };
    case "SYNCED":
      return { activeIndex: 5, failed: false };
    case "SYNC_FAILED":
      return { activeIndex: 4, failed: true };
    case "REJECTED":
      return { activeIndex: 3, failed: true };
    default:
      return { activeIndex: 2, failed: false };
  }
}

function focusStepForDocumentDetail(input: {
  issue: DetailIssue | null;
  status: string;
}) {
  if (input.issue === "missing_document_data") {
    return "03";
  }

  if (input.issue === "missing_account_code") {
    return "05";
  }

  if (
    input.issue === "missing_counterparty" ||
    input.issue === "sql_object_not_confirmed"
  ) {
    return "04";
  }

  switch (input.status) {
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
      return "04";
  }
}

function focusStepLabel(step: string) {
  switch (step) {
    case "03":
      return "AI extraction";
    case "04":
      return "Confirmation";
    case "05":
      return "SQL sync";
    default:
      return "current step";
  }
}

function safeNumber(value: string) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function formatDateTime(value: string | null | undefined) {
  return value ? value.replace("T", " ").slice(0, 16) : "—";
}

function buildContactHref(
  workspaceSlug: string,
  documentType: string,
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

function resolveCustomerDeliveryErrorResolution(input: {
  workspaceSlug: string;
  documentType: string;
  partyContactId?: string | null;
  errorLabel?: string | null;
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
      } satisfies CustomerDeliveryErrorResolution;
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
      } satisfies CustomerDeliveryErrorResolution;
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
      } satisfies CustomerDeliveryErrorResolution;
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
      } satisfies CustomerDeliveryErrorResolution;
    default:
      return null;
  }
}

export function DocumentDetailClient({
  workspaceSlug,
  documentId,
  documentType,
  fileUrl,
  sourceFileName,
  documentStatus,
  businessConfirmationStatus,
  header: initialHeader,
  extraction,
  counterparties,
  lineItems: initialLineItems,
  customerConfirmationTask,
  latestSyncResult,
  detailIssue,
  returnTo,
  returnLabel,
}: DocumentDetailClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [sqlResultNotice, setSqlResultNotice] = useState<{
    tone: "success" | "error";
    message: string;
  } | null>(null);
  const [customerConfirmationNotice, setCustomerConfirmationNotice] = useState<{
    tone: "success" | "error";
    message: string;
    nextHref?: string | null;
    nextActionLabel?: string | null;
  } | null>(null);
  const isPurchaseFlow = documentType === "PURCHASE_INVOICE";
  const counterpartyLabel = isPurchaseFlow ? "Supplier" : "Customer";
  const defaultTargetSqlObject = isPurchaseFlow
    ? "SUPPLIERINVOICE"
    : "CUSTOMERINVOICE";
  const businessDirection = isPurchaseFlow
    ? "PURCHASE_PAYABLE"
    : "SALES_RECEIVABLE";
  const counterpartyRole = isPurchaseFlow ? "SUPPLIER" : "CUSTOMER";
  const targetSqlObjectOptions = isPurchaseFlow
    ? [
        { value: "SUPPLIERINVOICE", label: "Supplier Invoice" },
        { value: "PURCHASEINVOICE", label: "Purchase Invoice" },
      ]
    : [{ value: "CUSTOMERINVOICE", label: "Customer Invoice" }];
  const [header, setHeader] = useState(initialHeader);
  const targetSqlObject = header.resolvedSqlObjectType || defaultTargetSqlObject;
  const [lineItems, setLineItems] = useState(
    initialLineItems.length
      ? initialLineItems
      : [
          {
            seq: 1,
            itemCode: "",
            description: "",
            qty: "",
            unitPrice: "",
            amount: "",
            taxCode: "",
            taxRateText: "",
            accountCode: "",
          },
        ],
  );
  const customerDeliveryError = customerConfirmationTask?.lastDeliveryError
    ? classifyCustomerDeliveryError({
        message: customerConfirmationTask.lastDeliveryError,
      })
    : null;
  const customerConfirmationReturnHref = `/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance/documents/${encodeURIComponent(documentId)}#finance-customer-confirmation`;
  const customerDeliveryErrorResolution = resolveCustomerDeliveryErrorResolution(
    {
      workspaceSlug,
      documentType,
      partyContactId: header.partyContactId || null,
      errorLabel: customerDeliveryError?.label || null,
      returnTo: customerConfirmationReturnHref,
      returnLabel: "Back to customer confirmation",
    },
  );
  const activeIssue = (detailIssue || null) as DetailIssue | null;

  function issueBanner(
    issue: DetailIssue,
    title: string,
    description: string,
    actions?: ReactNode,
  ) {
    if (activeIssue !== issue) {
      return null;
    }

    return (
      <div className="mb-3 rounded-md border border-warn/40 bg-warn-soft px-4 py-3 text-sm text-warn">
        <div className="font-semibold">Jumped from an AI workbench alert</div>
        <div className="mt-1">
          {title}: {description}
        </div>
        {actions ? (
          <div className="mt-3 flex flex-wrap gap-2">{actions}</div>
        ) : null}
      </div>
    );
  }

  function updateLine(
    seq: number,
    field: keyof DocumentLineState,
    value: string,
  ) {
    setLineItems((current) =>
      current.map((line) =>
        line.seq === seq ? { ...line, [field]: value } : line,
      ),
    );
  }

  function performAction(action: () => Promise<void>) {
    setError(null);
    setSuccess(null);
    setSqlResultNotice(null);
    setCustomerConfirmationNotice(null);

    startTransition(async () => {
      try {
        await action();
        router.refresh();
      } catch (nextError) {
        setError(
          nextError instanceof Error ? nextError.message : "Action failed.",
        );
      }
    });
  }

  async function copyToClipboard(value: string, label: string) {
    setError(null);
    setSuccess(null);
    setSqlResultNotice(null);
    setCustomerConfirmationNotice(null);

    if (!value) {
      setError(`${label} is not available.`);
      return;
    }

    if (!navigator.clipboard) {
      setError("This browser does not support copying to the clipboard.");
      return;
    }

    try {
      await navigator.clipboard.writeText(value);
      setSuccess(`${label} copied.`);
    } catch {
      setError(`Failed to copy ${label}.`);
    }
  }

  async function runExtraction() {
    const response = await fetch(
      `/api/workspaces/${encodeURIComponent(workspaceSlug)}/finance/documents/${encodeURIComponent(documentId)}/extract`,
      {
        method: "POST",
      },
    );
    const payload = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        typeof payload.error === "string"
          ? payload.error
          : "AI extraction failed.",
      );
    }

    setSuccess("AI extraction completed.");
  }

  function focusSqlResult(
    message: string,
    tone: "success" | "error" = "success",
  ) {
    setSqlResultNotice({ tone, message });

    if (typeof window === "undefined") {
      return;
    }

    window.location.hash = "finance-sql-result";
    window.requestAnimationFrame(() => {
      document.getElementById("finance-sql-result")?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });
  }

  function focusCustomerConfirmation(
    message: string,
    tone: "success" | "error" = "success",
    nextAction?: { href: string; label: string } | null,
  ) {
    setCustomerConfirmationNotice({
      tone,
      message,
      nextHref: nextAction?.href || null,
      nextActionLabel: nextAction?.label || null,
    });

    if (typeof window === "undefined") {
      return;
    }

    window.location.hash = "finance-customer-confirmation";
    window.requestAnimationFrame(() => {
      document
        .getElementById("finance-customer-confirmation")
        ?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
    });
  }

  async function saveDraft() {
    const response = await fetch(
      `/api/workspaces/${encodeURIComponent(workspaceSlug)}/finance/documents/${encodeURIComponent(documentId)}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          partyContactId: header.partyContactId || null,
          resolvedSqlObjectType: targetSqlObject || null,
          docNo: header.docNo || null,
          docDate: header.docDate || null,
          currencyCode: header.currencyCode || null,
          description: header.description || null,
          subtotalAmount: safeNumber(header.subtotalAmount),
          taxAmount: safeNumber(header.taxAmount),
          totalAmount: safeNumber(header.totalAmount),
          lineItems: lineItems.map((line) => ({
            seq: line.seq,
            itemCode: line.itemCode || null,
            description: line.description || null,
            qty: safeNumber(line.qty),
            unitPrice: safeNumber(line.unitPrice),
            amount: safeNumber(line.amount),
            taxCode: line.taxCode || null,
            taxRateText: line.taxRateText || null,
            accountCode: line.accountCode || null,
          })),
        }),
      },
    );
    const payload = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        typeof payload.error === "string"
          ? payload.error
          : "Failed to save draft.",
      );
    }

    setSuccess("Draft saved.");
  }

  async function confirmBusiness() {
    if (!header.partyContactId) {
      throw new Error(`Select a ${counterpartyLabel.toLowerCase()} first.`);
    }

    const response = await fetch(
      `/api/workspaces/${encodeURIComponent(workspaceSlug)}/finance/documents/${encodeURIComponent(documentId)}/business-confirmation`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          resolvedSqlObjectType: targetSqlObject,
          businessDirection,
          counterpartyRole,
          partyContactId: header.partyContactId,
        }),
      },
    );
    const payload = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        typeof payload.error === "string"
          ? payload.error
          : "Failed to confirm business assignment.",
      );
    }

    setSuccess(
      `${counterpartyLabel} and target SQL object confirmed.`,
    );
  }

  async function syncSql() {
    const response = await fetch(
      `/api/workspaces/${encodeURIComponent(workspaceSlug)}/finance/documents/${encodeURIComponent(documentId)}/sync-sql`,
      {
        method: "POST",
      },
    );
    const payload = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        typeof payload.error === "string"
          ? payload.error
          : "Failed to sync to SQL.",
      );
    }

    setSuccess("Posted to SQL and verified with a read-back.");
    focusSqlResult("Re-sync completed. See the latest SQL result below.");
  }

  async function confirmSync(mode: "ACCOUNTANT" | "CUSTOMER") {
    const response = await fetch(
      `/api/workspaces/${encodeURIComponent(workspaceSlug)}/finance/documents/${encodeURIComponent(documentId)}/internal-confirmation`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ mode }),
      },
    );
    const payload = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        typeof payload.error === "string"
          ? payload.error
          : "Failed to confirm sync.",
      );
    }

    if (payload.syncError) {
      setSuccess(
        mode === "ACCOUNTANT"
          ? `Accountant confirmed, but the automatic SQL sync failed: ${String(payload.syncError)}`
          : `Customer confirmation recorded, but the automatic SQL sync failed: ${String(payload.syncError)}`,
      );
      focusSqlResult(
        "Confirmation completed, but the automatic sync failed. See the latest SQL result below.",
        "error",
      );
      return;
    }

    setSuccess(
      mode === "ACCOUNTANT"
        ? "Accountant confirmed. The document was synced to SQL automatically."
        : "Customer confirmation recorded. The document was synced to SQL automatically.",
    );
    focusSqlResult(
      "Confirmation completed and synced. See the latest SQL result below.",
    );
  }

  async function requestCustomerConfirmation() {
    const response = await fetch(
      `/api/workspaces/${encodeURIComponent(workspaceSlug)}/finance/documents/${encodeURIComponent(documentId)}/request-customer-confirmation`,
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

    setSuccess(
      typeof payload.task?.confirmationUrl === "string"
        ? "Moved to the customer confirmation queue and generated an external confirmation link."
        : "Moved to the customer confirmation queue.",
    );
    focusCustomerConfirmation(
      "Customer confirmation started. See the latest link and status below.",
    );
  }

  async function sendCustomerConfirmation() {
    const response = await fetch(
      `/api/workspaces/${encodeURIComponent(workspaceSlug)}/finance/documents/${encodeURIComponent(documentId)}/send-customer-confirmation`,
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
      const resolution = resolveCustomerDeliveryErrorResolution({
        workspaceSlug,
        documentType,
        partyContactId: header.partyContactId || null,
        errorLabel: classifiedError.label,
        returnTo: customerConfirmationReturnHref,
        returnLabel: "Back to customer confirmation",
      });

      if (payload.refreshDocument) {
        router.refresh();
      }

      focusCustomerConfirmation(
        "The customer confirmation email failed to send. See the latest delivery status and reason below.",
        "error",
        resolution
          ? {
              href: resolution.href,
              label: resolution.actionLabel,
            }
          : null,
      );

      throw new Error(errorMessage);
    }

    setSuccess(
      typeof payload.task?.customerEmail === "string"
        ? `Customer confirmation email sent to ${payload.task.customerEmail}.`
        : "Customer confirmation email sent.",
    );
    focusCustomerConfirmation(
      "Customer confirmation email sent. See the latest delivery status below.",
    );
  }

  const riskFlags = extraction?.persistedRiskFlags?.length
    ? extraction.persistedRiskFlags
    : extraction?.riskFlags || [];
  const requiresAccountantConfirmation =
    header.syncDecision === "REQUIRES_ACCOUNTANT_CONFIRMATION";
  const requiresCustomerOrAccountantConfirmation =
    header.syncDecision === "REQUIRES_ACCOUNTANT_OR_CUSTOMER_CONFIRMATION";
  const confirmationSatisfied =
    header.syncDecision === "AUTO_SYNC" ||
    Boolean(header.accountantConfirmedAt) ||
    Boolean(header.customerConfirmedAt);
  const syncResult = (latestSyncResult || null) as LatestSyncResultShape;
  const workbenchHref = `/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance/ai?focusDocument=${encodeURIComponent(documentId)}`;
  const financeHomeFocusStep = focusStepForDocumentDetail({
    issue: activeIssue,
    status: documentStatus,
  });
  const financeHomeHref = `/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance?focusStep=${financeHomeFocusStep}#finance-process-overview`;

  const status = statusMeta(documentStatus);
  const businessConfirmed = businessConfirmationStatus === "CONFIRMED";
  const progress = progressStateForStatus(documentStatus);
  const confidenceScore =
    typeof extraction?.confidenceScore === "number"
      ? extraction.confidenceScore
      : null;
  const confidencePct =
    confidenceScore === null
      ? "—"
      : `${Math.round(confidenceScore <= 1 ? confidenceScore * 100 : confidenceScore)}%`;

  const fieldClass =
    "h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20";
  const labelClass =
    "block text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground";

  return (
    <div className="space-y-5">
      {/* ---------- Header bar ---------- */}
      <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[12px] font-medium text-muted-foreground">
              {isPurchaseFlow ? "Purchase invoice" : "Sales invoice"}
            </p>
            <h1 className="mt-1 truncate text-2xl font-semibold tracking-tight text-foreground">
              {sourceFileName}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Badge tone={status.tone}>{status.label}</Badge>
              <span className="text-sm text-muted-foreground">
                Business assignment:{" "}
                <span className="font-medium text-foreground">
                  {businessConfirmationLabel(businessConfirmationStatus)}
                </span>
              </span>
            </div>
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
              Back to launchpad ({focusStepLabel(financeHomeFocusStep)})
            </Link>
          </div>
        </div>

        {/* progress steps */}
        <div className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-md border border-border bg-border sm:grid-cols-5">
          {PROGRESS_STEPS.map((step, index) => {
            const stepNo = index + 1;
            const done = stepNo < progress.activeIndex;
            const current = stepNo === progress.activeIndex;
            const failed = current && progress.failed;
            return (
              <div
                key={step.key}
                className={cn(
                  "px-3 py-2.5",
                  failed
                    ? "bg-danger-soft"
                    : done
                      ? "bg-accent"
                      : current
                        ? "bg-accent-soft"
                        : "bg-card",
                )}
              >
                <div className="text-[11px] font-bold tracking-wide text-muted-foreground">
                  STEP {String(stepNo).padStart(2, "0")}
                </div>
                <div
                  className={cn(
                    "mt-0.5 text-[13px] font-semibold",
                    failed ? "text-danger" : "text-foreground",
                  )}
                >
                  {step.title}
                </div>
                <div className="mt-0.5 text-[11.5px] text-muted-foreground">
                  {failed ? "Needs repair" : step.desc}
                </div>
              </div>
            );
          })}
        </div>

        {error ? (
          <p className="mt-4 rounded-md border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-danger">
            {error}
          </p>
        ) : null}
        {success ? (
          <p className="mt-4 rounded-md border border-ok/40 bg-ok-soft px-3 py-2 text-sm text-ok">
            {success}
          </p>
        ) : null}
      </section>

      {/* ---------- Body: PDF + details / actions ---------- */}
      <div className="grid gap-5 xl:grid-cols-[1fr_400px]">
        {/* LEFT: PDF preview + editable document */}
        <div className="space-y-5">
          <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-foreground">
              Source document
            </h2>
            <div className="mt-3 overflow-hidden rounded-md border border-border bg-muted">
              <iframe
                src={fileUrl}
                title={sourceFileName}
                className="h-[640px] w-full bg-white"
              />
            </div>
          </section>

          <section
            id="finance-document-header"
            className="scroll-mt-24 rounded-lg border border-border bg-card p-5 shadow-sm"
          >
            <h2 className="text-sm font-semibold text-foreground">
              Document header
            </h2>
            {issueBanner(
              "missing_counterparty",
              `Select a ${counterpartyLabel.toLowerCase()} first`,
              `Choose the correct ${counterpartyLabel.toLowerCase()} before running sync or confirmation again.`,
              <>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => performAction(confirmBusiness)}
                  disabled={isPending}
                >
                  Confirm business assignment
                </Button>
                <Link
                  href={workbenchHref}
                  className="inline-flex h-9 items-center rounded-md border border-warn/40 bg-card px-3 text-[13px] font-medium text-warn hover:bg-warn-soft"
                >
                  Back to AI workbench
                </Link>
              </>,
            )}
            <div className="mt-3 grid gap-4 md:grid-cols-2">
              <label className="space-y-1.5">
                <span className={labelClass}>{counterpartyLabel}</span>
                <select
                  value={header.partyContactId}
                  onChange={(event) =>
                    setHeader((current) => ({
                      ...current,
                      partyContactId: event.target.value,
                    }))
                  }
                  className={fieldClass}
                >
                  <option value="">
                    Select {counterpartyLabel.toLowerCase()}
                  </option>
                  {counterparties.map((counterparty) => (
                    <option key={counterparty.id} value={counterparty.id}>
                      {counterparty.code} — {counterparty.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1.5">
                <span className={labelClass}>Target SQL object</span>
                <select
                  value={targetSqlObject}
                  onChange={(event) =>
                    setHeader((current) => ({
                      ...current,
                      resolvedSqlObjectType: event.target.value,
                    }))
                  }
                  className={fieldClass}
                >
                  {targetSqlObjectOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1.5">
                <span className={labelClass}>Document no</span>
                <input
                  value={header.docNo}
                  onChange={(event) =>
                    setHeader((current) => ({
                      ...current,
                      docNo: event.target.value,
                    }))
                  }
                  className={fieldClass}
                />
              </label>
              <label className="space-y-1.5">
                <span className={labelClass}>Document date</span>
                <input
                  type="date"
                  value={header.docDate}
                  onChange={(event) =>
                    setHeader((current) => ({
                      ...current,
                      docDate: event.target.value,
                    }))
                  }
                  className={fieldClass}
                />
              </label>
              <label className="space-y-1.5">
                <span className={labelClass}>Currency</span>
                <input
                  value={header.currencyCode}
                  onChange={(event) =>
                    setHeader((current) => ({
                      ...current,
                      currencyCode: event.target.value,
                    }))
                  }
                  className={fieldClass}
                />
              </label>
              <label className="space-y-1.5">
                <span className={labelClass}>Total amount</span>
                <input
                  value={header.totalAmount}
                  onChange={(event) =>
                    setHeader((current) => ({
                      ...current,
                      totalAmount: event.target.value,
                    }))
                  }
                  className={cn(fieldClass, "tabular-nums")}
                />
              </label>
              <label className="space-y-1.5 md:col-span-2">
                <span className={labelClass}>Description</span>
                <textarea
                  value={header.description}
                  onChange={(event) =>
                    setHeader((current) => ({
                      ...current,
                      description: event.target.value,
                    }))
                  }
                  rows={2}
                  className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20"
                />
              </label>
            </div>
          </section>

          <section
            id="finance-line-items"
            className="scroll-mt-24 rounded-lg border border-border bg-card p-5 shadow-sm"
          >
            {issueBanner(
              "missing_account_code",
              "Add an account code",
              "At least one line is missing an account code. Fill it in, then re-sync to SQL.",
              <>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => performAction(saveDraft)}
                  disabled={isPending}
                >
                  Save draft
                </Button>
                <Button
                  type="button"
                  onClick={() => performAction(syncSql)}
                  disabled={
                    isPending || !businessConfirmed || !confirmationSatisfied
                  }
                >
                  Re-sync to SQL
                </Button>
              </>,
            )}
            <h2 className="text-sm font-semibold text-foreground">
              Line items
            </h2>
            <div className="mt-3 space-y-3">
              {lineItems.map((line) => (
                <div
                  key={line.seq}
                  className="rounded-md border border-border bg-muted/40 p-4"
                >
                  <div className="mb-3 text-[13px] font-semibold text-foreground">
                    Line {line.seq}
                  </div>
                  <div className="grid gap-3 md:grid-cols-2">
                    <input
                      value={line.itemCode}
                      onChange={(event) =>
                        updateLine(line.seq, "itemCode", event.target.value)
                      }
                      placeholder="Item code"
                      className={fieldClass}
                    />
                    <input
                      value={line.accountCode}
                      onChange={(event) =>
                        updateLine(line.seq, "accountCode", event.target.value)
                      }
                      placeholder="Account code"
                      className={fieldClass}
                    />
                    <input
                      value={line.taxCode}
                      onChange={(event) =>
                        updateLine(line.seq, "taxCode", event.target.value)
                      }
                      placeholder="Tax code"
                      className={fieldClass}
                    />
                    <input
                      value={line.amount}
                      onChange={(event) =>
                        updateLine(line.seq, "amount", event.target.value)
                      }
                      placeholder="Amount"
                      className={cn(fieldClass, "tabular-nums")}
                    />
                    <textarea
                      value={line.description}
                      onChange={(event) =>
                        updateLine(line.seq, "description", event.target.value)
                      }
                      placeholder="Line description"
                      rows={2}
                      className="rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20 md:col-span-2"
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* RIGHT: actions / confirmation / sync */}
        <div className="space-y-5">
          {/* Primary actions */}
          <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-foreground">Actions</h2>
            <div className="mt-3 flex flex-col gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => performAction(runExtraction)}
                disabled={isPending}
              >
                {isPending ? "Working…" : "Run AI extraction"}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => performAction(saveDraft)}
                disabled={isPending}
              >
                Save draft
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => performAction(confirmBusiness)}
                disabled={isPending}
              >
                Confirm {counterpartyLabel.toLowerCase()} + SQL object
              </Button>
              {requiresAccountantConfirmation ||
              requiresCustomerOrAccountantConfirmation ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => performAction(() => confirmSync("ACCOUNTANT"))}
                  disabled={isPending || !businessConfirmed}
                >
                  Accountant confirm to sync
                </Button>
              ) : null}
              {requiresCustomerOrAccountantConfirmation ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => performAction(requestCustomerConfirmation)}
                  disabled={isPending || !businessConfirmed}
                >
                  Move to customer confirmation
                </Button>
              ) : null}
              {requiresCustomerOrAccountantConfirmation ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => performAction(sendCustomerConfirmation)}
                  disabled={isPending || !businessConfirmed}
                >
                  {customerConfirmationTask?.sentCount
                    ? "Resend confirmation email"
                    : "Send confirmation email"}
                </Button>
              ) : null}
              {requiresCustomerOrAccountantConfirmation ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => performAction(() => confirmSync("CUSTOMER"))}
                  disabled={isPending || !businessConfirmed}
                >
                  Confirm on behalf of customer
                </Button>
              ) : null}
              <Button
                type="button"
                onClick={() => performAction(syncSql)}
                disabled={
                  isPending || !businessConfirmed || !confirmationSatisfied
                }
              >
                Sync to SQL
              </Button>
            </div>
          </section>

          {/* Confirmation / decision summary */}
          <section
            id="finance-sync-decision"
            className="scroll-mt-24 rounded-lg border border-border bg-card p-5 shadow-sm"
          >
            {issueBanner(
              "sql_object_not_confirmed",
              "Confirm the target SQL object",
              "Check this document's sync decision and target object, then re-sync.",
              <>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => performAction(confirmBusiness)}
                  disabled={isPending}
                >
                  Confirm business assignment
                </Button>
                <Button
                  type="button"
                  onClick={() => performAction(syncSql)}
                  disabled={
                    isPending || !businessConfirmed || !confirmationSatisfied
                  }
                >
                  Re-sync to SQL
                </Button>
              </>,
            )}
            <h2 className="text-sm font-semibold text-foreground">
              Confirmation
            </h2>
            <dl className="mt-3 space-y-2.5 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Risk level</dt>
                <dd>
                  <Badge
                    tone={
                      riskLevelLabel(header.riskLevel) === "High risk"
                        ? "danger"
                        : "ok"
                    }
                  >
                    {riskLevelLabel(header.riskLevel)}
                  </Badge>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Sync decision</dt>
                <dd className="text-right font-medium text-foreground">
                  {syncDecisionLabel(header.syncDecision)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Confidence</dt>
                <dd className="font-medium tabular-nums text-foreground">
                  {confidencePct}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Accountant confirmed</dt>
                <dd className="font-medium text-foreground">
                  {header.accountantConfirmedAt ? "Yes" : "No"}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Customer confirmed</dt>
                <dd className="font-medium text-foreground">
                  {header.customerConfirmedAt ? "Yes" : "No"}
                </dd>
              </div>
            </dl>
            {riskFlags.length ? (
              <div className="mt-3 border-t border-border pt-3">
                <div className={labelClass}>Risk flags</div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {riskFlags.map((flag) => (
                    <span
                      key={flag}
                      className="rounded-full bg-warn-soft px-2.5 py-0.5 text-[12px] font-medium text-warn"
                    >
                      {humanize(flag)}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}
          </section>

          {/* Customer confirmation */}
          {customerConfirmationTask ? (
            <section
              id="finance-customer-confirmation"
              className="scroll-mt-24 rounded-lg border border-border bg-card p-5 shadow-sm"
            >
              {customerConfirmationNotice ? (
                <div
                  className={cn(
                    "mb-3 rounded-md px-3 py-2 text-sm",
                    customerConfirmationNotice.tone === "success"
                      ? "border border-ok/40 bg-ok-soft text-ok"
                      : "border border-danger/40 bg-danger-soft text-danger",
                  )}
                >
                  {customerConfirmationNotice.message}
                  {customerConfirmationNotice.nextHref &&
                  customerConfirmationNotice.nextActionLabel ? (
                    <div className="mt-2">
                      <Link
                        href={customerConfirmationNotice.nextHref}
                        className="inline-flex h-8 items-center rounded-md border border-current/30 bg-card px-3 text-[13px] font-medium"
                      >
                        {customerConfirmationNotice.nextActionLabel}
                      </Link>
                    </div>
                  ) : null}
                </div>
              ) : null}
              <h2 className="text-sm font-semibold text-foreground">
                Customer confirmation
              </h2>
              <dl className="mt-3 space-y-2.5 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Status</dt>
                  <dd>
                    <Badge
                      tone={customerTaskStatusTone(
                        customerConfirmationTask.status,
                      )}
                    >
                      {humanize(customerConfirmationTask.status)}
                    </Badge>
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Email</dt>
                  <dd className="truncate text-right font-medium text-foreground">
                    {customerConfirmationTask.customerEmail || "Not set"}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Times sent</dt>
                  <dd className="font-medium tabular-nums text-foreground">
                    {customerConfirmationTask.sentCount}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Last sent</dt>
                  <dd className="font-medium text-foreground">
                    {customerConfirmationTask.lastSentAt
                      ? formatDateTime(customerConfirmationTask.lastSentAt)
                      : "Not sent"}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Delivery</dt>
                  <dd className="font-medium text-foreground">
                    {customerConfirmationTask.lastDeliveryStatus
                      ? humanize(customerConfirmationTask.lastDeliveryStatus)
                      : "Not sent"}
                  </dd>
                </div>
                {customerConfirmationTask.decision ? (
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-muted-foreground">Decision</dt>
                    <dd className="font-medium text-foreground">
                      {humanize(customerConfirmationTask.decision)}
                    </dd>
                  </div>
                ) : null}
              </dl>
              {customerConfirmationTask.confirmationUrl ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      copyToClipboard(
                        customerConfirmationTask.confirmationUrl,
                        "Confirmation link",
                      )
                    }
                    disabled={isPending}
                  >
                    Copy confirmation link
                  </Button>
                  <a
                    href={customerConfirmationTask.confirmationUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-8 items-center rounded-md border border-input bg-card px-3 text-[13px] font-medium text-foreground transition hover:bg-muted"
                  >
                    Open confirmation page
                  </a>
                </div>
              ) : null}
              {customerConfirmationTask.lastDeliveryError ? (
                <div className="mt-3 rounded-md border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-danger">
                  {customerDeliveryError?.label
                    ? humanize(customerDeliveryError.label)
                    : "Delivery error"}
                </div>
              ) : null}
              {customerDeliveryErrorResolution ? (
                <div className="mt-3 rounded-md border border-warn/40 bg-warn-soft px-3 py-2 text-sm text-warn">
                  <div className="font-semibold">Suggested fix</div>
                  <div className="mt-1">
                    {customerDeliveryErrorResolution.description}
                  </div>
                  <div className="mt-2">
                    <Link
                      href={customerDeliveryErrorResolution.href}
                      className="inline-flex h-8 items-center rounded-md border border-warn/50 bg-card px-3 text-[13px] font-medium text-warn"
                    >
                      {customerDeliveryErrorResolution.actionLabel}
                    </Link>
                  </div>
                </div>
              ) : null}
            </section>
          ) : null}

          {/* SQL sync result (business-level only) */}
          <section
            id="finance-sql-result"
            className="scroll-mt-24 rounded-lg border border-border bg-card p-5 shadow-sm"
          >
            {sqlResultNotice ? (
              <div
                className={cn(
                  "mb-3 rounded-md px-3 py-2 text-sm",
                  sqlResultNotice.tone === "success"
                    ? "border border-ok/40 bg-ok-soft text-ok"
                    : "border border-danger/40 bg-danger-soft text-danger",
                )}
              >
                {sqlResultNotice.message}
              </div>
            ) : null}
            <h2 className="text-sm font-semibold text-foreground">
              SQL sync result
            </h2>
            <dl className="mt-3 space-y-2.5 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">SQL document no</dt>
                <dd className="font-medium tabular-nums text-foreground">
                  {syncResult?.sqlDocNo || "—"}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Job status</dt>
                <dd className="font-medium text-foreground">
                  {humanize(
                    syncResult?.latestJob?.status ||
                      syncResult?.documentStatus ||
                      "",
                  ) || "—"}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Started</dt>
                <dd className="font-medium text-foreground">
                  {formatDateTime(syncResult?.latestJob?.createdAt)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Finished</dt>
                <dd className="font-medium text-foreground">
                  {formatDateTime(syncResult?.latestJob?.finishedAt)}
                </dd>
              </div>
            </dl>
            {syncResult?.latestJob?.lastErrorMessage ? (
              <div className="mt-3 rounded-md border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-danger">
                {syncResult.latestJob.lastErrorMessage}
              </div>
            ) : null}
            <div className="mt-3 flex flex-wrap gap-2">
              <Link
                href={`/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance/sync-jobs`}
                className="inline-flex h-8 items-center rounded-md border border-input bg-card px-3 text-[13px] font-medium text-foreground transition hover:bg-muted"
              >
                Open sync jobs
              </Link>
              {syncResult?.sqlDocNo ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    copyToClipboard(syncResult.sqlDocNo || "", "SQL document no")
                  }
                  disabled={isPending}
                >
                  Copy SQL document no
                </Button>
              ) : null}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
