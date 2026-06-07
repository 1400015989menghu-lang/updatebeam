"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { classifyCustomerDeliveryError } from "@/lib/finance/error-categorization";

type ActionReceipt = {
  tone: "success" | "error";
  title: string;
  detail?: string | null;
  sqlDocNo?: string | null;
  sqlDocKey?: string | null;
  customerEmail?: string | null;
  confirmationUrl?: string | null;
  syncJobsHref?: string | null;
  nextHref?: string | null;
  nextActionLabel?: string | null;
};

type ReviewQueueActionsProps = {
  workspaceSlug: string;
  documentId: string;
  documentType: string;
  documentStatus: string;
  syncDecision?: string | null;
  currentTargetSqlObject?: string | null;
  returnTo?: string | null;
  returnLabel?: string | null;
  currentPartyContactId?: string | null;
  contactOptions: Array<{
    id: string;
    code: string;
    name: string;
    contactType: string;
  }>;
  customerConfirmationTask: {
    sentCount: number;
    customerEmail: string | null;
    lastDeliveryError?: string | null;
    errorLabel?: string | null;
    confirmationUrl: string | null;
  } | null;
};

type DeliveryErrorResolution = {
  actionLabel: string;
  description: string;
  href: string;
};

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
      } satisfies DeliveryErrorResolution;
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
      } satisfies DeliveryErrorResolution;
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
      } satisfies DeliveryErrorResolution;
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
      } satisfies DeliveryErrorResolution;
    default:
      return null;
  }
}

const FIELD_CLASS =
  "h-9 w-full rounded-md border border-input bg-card px-2.5 text-[13px] text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20";

function ActionLink({
  href,
  children,
  external,
}: {
  href: string;
  children: ReactNode;
  external?: boolean;
}) {
  const className =
    "inline-flex h-7 items-center rounded-md border border-input bg-card px-2.5 text-[12px] font-medium text-foreground transition hover:bg-muted";
  if (external) {
    return (
      <a href={href} target="_blank" rel="noreferrer" className={className}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}

export function ReviewQueueActions({
  workspaceSlug,
  documentId,
  documentType,
  documentStatus,
  syncDecision,
  currentTargetSqlObject,
  returnTo,
  returnLabel,
  currentPartyContactId,
  contactOptions,
  customerConfirmationTask,
}: ReviewQueueActionsProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<ActionReceipt | null>(null);
  const [confirmationUrl, setConfirmationUrl] = useState(
    customerConfirmationTask?.confirmationUrl || null,
  );
  const [sentCount, setSentCount] = useState(
    customerConfirmationTask?.sentCount || 0,
  );
  const isPurchaseFlow = documentType === "PURCHASE_INVOICE";
  const counterpartyLabel = isPurchaseFlow ? "supplier" : "customer";
  const supportsCustomerConfirmationPath =
    documentStatus === "PENDING_INTERNAL_REVIEW" &&
    syncDecision === "REQUIRES_ACCOUNTANT_OR_CUSTOMER_CONFIRMATION";
  const businessContactOptions = contactOptions.filter(
    (option) =>
      option.contactType === (isPurchaseFlow ? "SUPPLIER" : "CUSTOMER"),
  );
  const [partyContactId, setPartyContactId] = useState(
    currentPartyContactId || "",
  );
  const targetSqlObject =
    currentTargetSqlObject ||
    (isPurchaseFlow ? "SUPPLIERINVOICE" : "CUSTOMERINVOICE");
  const returnQuery = returnTo
    ? `?${new URLSearchParams({
        returnTo,
        returnLabel: returnLabel || "Back",
      }).toString()}`
    : "";
  const documentHref = `/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance/documents/${encodeURIComponent(documentId)}${returnQuery}`;
  const syncJobsHref = `/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance/sync-jobs?documentId=${encodeURIComponent(documentId)}`;
  const failedSyncJobsHref = `${syncJobsHref}&status=failed`;
  const queueReturnQuery = returnTo
    ? `&${new URLSearchParams({
        returnTo,
        returnLabel: returnLabel || "Back",
      }).toString()}`
    : "";
  const internalQueueHref = `/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance/reviews?tab=internal${queueReturnQuery}`;
  const customerQueueHref = `/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance/reviews?tab=customer${queueReturnQuery}`;
  const customerQueueFailedHref = `${customerQueueHref}&delivery=failed`;
  const customerQueueNotSentHref = `${customerQueueHref}&delivery=not_sent`;
  const deliveryErrorResolution =
    documentStatus === "PENDING_CUSTOMER_CONFIRMATION"
      ? resolveCustomerDeliveryErrorResolution({
          workspaceSlug,
          documentType,
          partyContactId: currentPartyContactId,
          errorLabel: customerConfirmationTask?.errorLabel || null,
          returnTo: customerQueueFailedHref,
          returnLabel: "Back to customer confirmation queue",
        })
      : null;

  function runAction(action: () => Promise<void>) {
    setError(null);
    setSuccess(null);
    setReceipt(null);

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
          : "Failed to generate the customer confirmation link.",
      );
    }

    const nextUrl =
      typeof payload.task?.confirmationUrl === "string"
        ? payload.task.confirmationUrl
        : null;
    setConfirmationUrl(nextUrl);
    setSentCount(0);
    setSuccess(
      nextUrl
        ? "Moved to the customer confirmation queue and generated a confirmation link."
        : "Moved to the customer confirmation queue.",
    );
    setReceipt({
      tone: "success",
      title: "Moved to customer confirmation",
      detail: nextUrl
        ? "A confirmation link is ready to copy or open."
        : "This document has entered the customer confirmation flow.",
      confirmationUrl: nextUrl,
      nextHref: customerQueueNotSentHref,
      nextActionLabel: "Go to customer confirmation queue",
    });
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
        partyContactId: currentPartyContactId,
        errorLabel: classifiedError.label,
        returnTo: customerQueueFailedHref,
        returnLabel: "Back to customer confirmation queue",
      });

      setReceipt({
        tone: "error",
        title: "Confirmation email failed to send",
        detail: errorMessage,
        nextHref: resolution?.href || null,
        nextActionLabel: resolution?.actionLabel || null,
      });

      if (payload.refreshDocument) {
        router.refresh();
      }

      throw new Error(errorMessage);
    }

    const nextUrl =
      typeof payload.task?.confirmationUrl === "string"
        ? payload.task.confirmationUrl
        : confirmationUrl;
    setConfirmationUrl(nextUrl);
    setSentCount((current) => current + 1);
    setSuccess(
      typeof payload.task?.customerEmail === "string"
        ? `Confirmation email sent to ${payload.task.customerEmail}.`
        : "Confirmation email sent.",
    );
    setReceipt({
      tone: "success",
      title: "Confirmation email sent",
      detail:
        typeof payload.task?.customerEmail === "string"
          ? `Sent to ${payload.task.customerEmail}.`
          : "Waiting for the customer to open the confirmation link.",
      customerEmail:
        typeof payload.task?.customerEmail === "string"
          ? payload.task.customerEmail
          : null,
      confirmationUrl: nextUrl,
      nextHref: customerQueueHref,
      nextActionLabel: "View customer confirmation queue",
    });
  }

  async function confirmAsAccountant() {
    const response = await fetch(
      `/api/workspaces/${encodeURIComponent(workspaceSlug)}/finance/documents/${encodeURIComponent(documentId)}/internal-confirmation`,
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
      setSuccess(
        `Accountant confirmed, but the automatic SQL sync failed: ${String(payload.syncError)}`,
      );
      setReceipt({
        tone: "error",
        title: "Confirmed, but the automatic sync failed",
        detail: String(payload.syncError),
        syncJobsHref: failedSyncJobsHref,
        nextHref: failedSyncJobsHref,
        nextActionLabel: "Review failed sync jobs",
      });
      return;
    }

    setSuccess(
      typeof payload.syncResult?.sqlDocNo === "string"
        ? `Accountant confirmed and synced automatically. Posted as ${payload.syncResult.sqlDocNo}.`
        : "Accountant confirmed and synced automatically.",
    );
    setReceipt({
      tone: "success",
      title: "Confirmed and synced",
      detail: "View the latest sync result for this document.",
      sqlDocNo:
        typeof payload.syncResult?.sqlDocNo === "string"
          ? payload.syncResult.sqlDocNo
          : null,
      sqlDocKey:
        typeof payload.syncResult?.sqlDocKey === "string"
          ? payload.syncResult.sqlDocKey
          : null,
      syncJobsHref,
      nextHref: syncJobsHref,
      nextActionLabel: "View sync result",
    });
  }

  async function confirmBusiness() {
    if (!partyContactId) {
      throw new Error(`Select a ${counterpartyLabel} first.`);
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

    if (payload.autoSyncResult?.sqlDocNo) {
      setSuccess(
        `Business assignment confirmed and synced automatically. Posted as ${payload.autoSyncResult.sqlDocNo}.`,
      );
      setReceipt({
        tone: "success",
        title: "Assignment confirmed and synced",
        detail: "This document was posted directly.",
        sqlDocNo: payload.autoSyncResult.sqlDocNo,
        sqlDocKey:
          typeof payload.autoSyncResult?.sqlDocKey === "string"
            ? payload.autoSyncResult.sqlDocKey
            : null,
        syncJobsHref,
        nextHref: syncJobsHref,
        nextActionLabel: "View sync result",
      });
      return;
    }

    if (
      payload.assessment?.syncDecision === "REQUIRES_ACCOUNTANT_CONFIRMATION"
    ) {
      setSuccess(
        "Business assignment confirmed. The document is now awaiting accountant confirmation.",
      );
      setReceipt({
        tone: "success",
        title: "Business assignment confirmed",
        detail:
          "The document is now awaiting accountant confirmation; continue from this queue.",
        nextHref: internalQueueHref,
        nextActionLabel: "Go to accountant confirmation queue",
      });
      return;
    }

    if (
      payload.assessment?.syncDecision ===
      "REQUIRES_ACCOUNTANT_OR_CUSTOMER_CONFIRMATION"
    ) {
      setSuccess(
        "Business assignment confirmed. The document entered the customer / accountant confirmation flow.",
      );
      setReceipt({
        tone: "success",
        title: "Business assignment confirmed",
        detail: "The document entered the customer / accountant confirmation flow.",
        nextHref: customerQueueHref,
        nextActionLabel: "Go to customer confirmation queue",
      });
      return;
    }

    setSuccess("Business assignment confirmed.");
    setReceipt({
      tone: "success",
      title: "Business assignment confirmed",
      detail: "Continue with the remaining confirmation or sync steps.",
    });
  }

  async function syncToSql() {
    const response = await fetch(
      `/api/workspaces/${encodeURIComponent(workspaceSlug)}/finance/documents/${encodeURIComponent(documentId)}/sync-sql`,
      {
        method: "POST",
      },
    );
    const payload = await response.json().catch(() => ({}));

    if (!response.ok) {
      setReceipt({
        tone: "error",
        title: "Sync to SQL failed",
        detail:
          typeof payload.error === "string"
            ? payload.error
            : "Review the failure first, then retry or fix the data.",
        syncJobsHref: failedSyncJobsHref,
        nextHref: failedSyncJobsHref,
        nextActionLabel: "Review failed sync jobs",
      });
      throw new Error(
        typeof payload.error === "string"
          ? payload.error
          : "Sync to SQL failed.",
      );
    }

    setSuccess(
      typeof payload.result?.sqlDocNo === "string"
        ? `Synced to SQL. Posted as ${payload.result.sqlDocNo}.`
        : "Synced to SQL.",
    );
    setReceipt({
      tone: "success",
      title: "Sync to SQL complete",
      detail: "View the latest sync result for this document.",
      sqlDocNo:
        typeof payload.result?.sqlDocNo === "string"
          ? payload.result.sqlDocNo
          : null,
      sqlDocKey:
        typeof payload.result?.sqlDocKey === "string"
          ? payload.result.sqlDocKey
          : null,
      syncJobsHref,
      nextHref: syncJobsHref,
      nextActionLabel: "View sync result",
    });
  }

  async function copyConfirmationUrl() {
    if (!confirmationUrl) {
      setError("No customer confirmation link yet.");
      return;
    }

    if (!navigator.clipboard) {
      setError("This browser does not support copying to the clipboard.");
      return;
    }

    try {
      await navigator.clipboard.writeText(confirmationUrl);
      setError(null);
      setSuccess("Confirmation link copied.");
    } catch {
      setSuccess(null);
      setError("Failed to copy the confirmation link.");
    }
  }

  return (
    <div className="space-y-2">
      {documentStatus === "REQUIRES_BUSINESS_CONFIRMATION" ? (
        <div className="space-y-2 rounded-md border border-border bg-muted/40 p-2.5">
          <select
            value={partyContactId}
            onChange={(event) => setPartyContactId(event.target.value)}
            disabled={isPending}
            className={FIELD_CLASS}
          >
            <option value="">Select {counterpartyLabel}</option>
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
            Confirm assignment
          </Button>
        </div>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <ActionLink
          href={`/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance/documents/${encodeURIComponent(documentId)}`}
        >
          Review
        </ActionLink>
        {documentStatus === "PENDING_INTERNAL_REVIEW" ? (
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
        {supportsCustomerConfirmationPath ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => runAction(requestCustomerConfirmation)}
            disabled={isPending}
          >
            Move to customer
          </Button>
        ) : null}
        {documentStatus === "PENDING_CUSTOMER_CONFIRMATION" ? (
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => runAction(sendCustomerConfirmation)}
              disabled={isPending}
            >
              {sentCount ? "Resend email" : "Send email"}
            </Button>
            {!confirmationUrl ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => runAction(requestCustomerConfirmation)}
                disabled={isPending}
              >
                Generate link
              </Button>
            ) : null}
            {confirmationUrl ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={copyConfirmationUrl}
                disabled={isPending}
              >
                Copy link
              </Button>
            ) : null}
            {confirmationUrl ? (
              <ActionLink href={confirmationUrl} external>
                Open confirmation page
              </ActionLink>
            ) : null}
          </>
        ) : null}
        {documentStatus === "APPROVED" ? (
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
      {customerConfirmationTask?.customerEmail &&
      documentStatus === "PENDING_CUSTOMER_CONFIRMATION" ? (
        <div className="text-[12px] text-muted-foreground">
          Sent to: {customerConfirmationTask.customerEmail}
        </div>
      ) : null}
      {customerConfirmationTask?.errorLabel &&
      documentStatus === "PENDING_CUSTOMER_CONFIRMATION" ? (
        <div className="text-[12px] font-medium text-danger">
          Delivery issue detected
        </div>
      ) : null}
      {deliveryErrorResolution ? (
        <div className="rounded-md border border-warn/40 bg-warn-soft px-3 py-2 text-[12px] text-warn">
          <div className="font-semibold">Suggested fix</div>
          <div className="mt-1">{deliveryErrorResolution.description}</div>
          <div className="mt-2">
            <Link
              href={deliveryErrorResolution.href}
              className="inline-flex h-7 items-center rounded-md border border-warn/50 bg-card px-2.5 font-medium text-warn"
            >
              {deliveryErrorResolution.actionLabel}
            </Link>
          </div>
        </div>
      ) : null}
      {receipt ? (
        <div
          className={cn(
            "rounded-md border px-3 py-2 text-[12px]",
            receipt.tone === "success"
              ? "border-ok/40 bg-ok-soft text-ok"
              : "border-danger/40 bg-danger-soft text-danger",
          )}
        >
          <div className="font-semibold">{receipt.title}</div>
          {receipt.detail ? <div className="mt-1">{receipt.detail}</div> : null}
          {receipt.customerEmail ? (
            <div className="mt-1">Recipient: {receipt.customerEmail}</div>
          ) : null}
          {receipt.sqlDocNo ? (
            <div className="mt-1 tabular-nums">
              Document no: {receipt.sqlDocNo}
            </div>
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
            {receipt.syncJobsHref ? (
              <Link
                href={receipt.syncJobsHref}
                className="inline-flex h-7 items-center rounded-md border border-current/30 bg-card px-2.5 font-medium"
              >
                View sync result
              </Link>
            ) : null}
            <Link
              href={documentHref}
              className="inline-flex h-7 items-center rounded-md border border-current/30 bg-card px-2.5 font-medium"
            >
              Open document
            </Link>
          </div>
        </div>
      ) : null}
      {success ? (
        <div className="text-[12px] font-medium text-ok">{success}</div>
      ) : null}
      {error ? (
        <div className="text-[12px] font-medium text-danger">{error}</div>
      ) : null}
    </div>
  );
}
