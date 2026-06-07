import { appBaseUrl, createSecureToken, sendResendEmail } from "@/lib/monitoring";
import { syncDocumentToCustomerInvoice } from "@/lib/finance/customerinvoice";
import { syncDocumentToPurchaseInvoice } from "@/lib/finance/purchaseinvoice";
import { isPurchaseSideResolvedSqlObjectType } from "@/lib/finance/sql-object";
import { prisma } from "@/lib/prisma";

function publicConfirmationPath(token: string) {
  return `/finance/customer-confirm?token=${encodeURIComponent(token)}`;
}

export function buildFinanceCustomerConfirmationUrl(token: string) {
  return `${appBaseUrl()}${publicConfirmationPath(token)}`;
}

function financeDocumentTypeEmailLabel(value: string) {
  return value === "PURCHASE_INVOICE" ? "purchase invoice" : "sales invoice";
}

export async function createOrRefreshCustomerConfirmationTask(input: {
  workspaceId: string;
  documentId: string;
}) {
  const document = await prisma.financeDocument.findFirst({
    where: {
      id: input.documentId,
      workspaceId: input.workspaceId,
    },
    include: {
      header: {
        include: {
          partyContact: true,
        },
      },
      approvals: {
        where: {
          approvalType: "CUSTOMER",
        },
        orderBy: {
          createdAt: "desc",
        },
        take: 1,
      },
    },
  });

  if (!document || !document.header) {
    throw new Error("Document not found in this workspace.");
  }

  if (document.header.businessConfirmationStatus !== "CONFIRMED") {
    throw new Error(
      "Business confirmation is still required before customer confirmation can be requested.",
    );
  }

  if (
    document.header.syncDecision !==
    "REQUIRES_ACCOUNTANT_OR_CUSTOMER_CONFIRMATION"
  ) {
    throw new Error("This document does not support the customer-confirmation path.");
  }

  const customerToken = createSecureToken();
  const latestTask = document.approvals[0] || null;

  const approvalTask = latestTask
      ? await prisma.financeApprovalTask.update({
        where: { id: latestTask.id },
        data: {
          status: "PENDING",
          customerEmail: document.header.partyContact?.email || null,
          customerToken,
          sentCount: 0,
          lastSentAt: null,
          lastDeliveryProvider: null,
          lastDeliveryMessageId: null,
          lastDeliveryStatus: null,
          lastDeliveryEventType: null,
          lastDeliveryEventAt: null,
          lastDeliveryError: null,
          decision: null,
          comment: null,
          decidedAt: null,
        },
      })
    : await prisma.financeApprovalTask.create({
        data: {
          documentId: input.documentId,
          approvalType: "CUSTOMER",
          status: "PENDING",
          customerEmail: document.header.partyContact?.email || null,
          customerToken,
        },
      });

  await prisma.financeDocument.update({
    where: { id: input.documentId },
    data: {
      reviewMode: "CUSTOMER",
      status: "PENDING_CUSTOMER_CONFIRMATION",
      currentStep: "awaiting_customer_confirmation",
    },
  });

  return {
    approvalTaskId: approvalTask.id,
    customerEmail: approvalTask.customerEmail,
    customerToken,
    confirmationPath: publicConfirmationPath(customerToken),
    confirmationUrl: buildFinanceCustomerConfirmationUrl(customerToken),
  };
}

export async function syncConfirmedDocumentToSql(input: {
  workspaceId: string;
  documentId: string;
}) {
  const document = await prisma.financeDocument.findFirst({
    where: {
      id: input.documentId,
      workspaceId: input.workspaceId,
    },
    include: {
      header: true,
    },
  });

  if (!document || !document.header?.resolvedSqlObjectType) {
    throw new Error("Document or SQL object confirmation not found.");
  }

  return isPurchaseSideResolvedSqlObjectType(
    document.header.resolvedSqlObjectType,
  )
    ? syncDocumentToPurchaseInvoice(input)
    : syncDocumentToCustomerInvoice(input);
}

export async function loadCustomerConfirmationPreview(token: string) {
  const approvalTask = await prisma.financeApprovalTask.findUnique({
    where: {
      customerToken: token,
    },
    include: {
      document: {
        include: {
          workspace: {
            select: {
              id: true,
              slug: true,
              name: true,
            },
          },
          header: {
            include: {
              partyContact: true,
            },
          },
          lineItems: {
            orderBy: { seq: "asc" },
          },
          extractions: {
            orderBy: { createdAt: "desc" },
            take: 1,
          },
        },
      },
    },
  });

  return approvalTask;
}

export async function sendCustomerConfirmationEmail(input: {
  workspaceId: string;
  documentId: string;
}) {
  const task = await createOrRefreshCustomerConfirmationTask({
    workspaceId: input.workspaceId,
    documentId: input.documentId,
  });
  const approvalTask = await prisma.financeApprovalTask.findUnique({
    where: {
      id: task.approvalTaskId,
    },
    include: {
      document: {
        include: {
          workspace: true,
          header: {
            include: {
              partyContact: true,
            },
          },
        },
      },
    },
  });

  if (!approvalTask || !approvalTask.document.header) {
    throw new Error("Customer confirmation task could not be loaded.");
  }

  if (!approvalTask.customerEmail) {
    const message =
      "The selected customer/supplier does not have an email address.";

    await prisma.financeApprovalTask.update({
      where: { id: approvalTask.id },
      data: {
        lastDeliveryStatus: "FAILED",
        lastDeliveryError: message,
      },
    });

    throw new Error(message);
  }

  const header = approvalTask.document.header;
  const emailTypeLabel = financeDocumentTypeEmailLabel(
    approvalTask.document.documentType,
  );
  const counterpartyLabel =
    approvalTask.document.documentType === "PURCHASE_INVOICE" ? "Supplier" : "Customer";
  const docNo = header.docNo || approvalTask.document.sourceFileName;
  const docDate = header.docDate ? header.docDate.toISOString().slice(0, 10) : "-";
  const totalAmount = header.totalAmount ? String(header.totalAmount) : "-";
  const currencyCode = header.currencyCode || "";
  const counterpartyName = header.partyContact?.name || "-";
  const confirmationUrl = task.confirmationUrl;
  const amountLine = `${currencyCode} ${totalAmount}`.trim();
  const subjectTypeLabel =
    approvalTask.document.documentType === "PURCHASE_INVOICE"
      ? "Purchase Invoice"
      : "Sales Invoice";

  const text = [
    `${subjectTypeLabel} Confirmation Request`,
    "",
    `Please review and confirm whether this AI-extracted ${emailTypeLabel} is correct.`,
    `Workspace: ${approvalTask.document.workspace.name}`,
    `Document No.: ${docNo}`,
    `Date: ${docDate}`,
    `${counterpartyLabel}: ${counterpartyName}`,
    `Total Amount: ${amountLine}`,
    "",
    `Open confirmation page: ${confirmationUrl}`,
    "",
    "If you were not expecting this email, you can safely ignore it.",
  ].join("\n");

  const html = `
    <div style="font-family:Arial,sans-serif;line-height:1.6;color:#111827">
      <h2 style="margin-bottom:8px">${subjectTypeLabel} Confirmation Request</h2>
      <p>Please review and confirm whether this AI-extracted ${emailTypeLabel} is correct. After confirmation, the system will continue syncing it to SQL automatically.</p>
      <div style="margin:16px 0;padding:16px;border:1px solid #e5e7eb;border-radius:16px;background:#f8fafc">
        <p style="margin:0 0 8px;font-weight:600;color:#0f172a">Details to review</p>
        <ul style="margin:0;padding-left:18px">
          <li>Workspace: ${approvalTask.document.workspace.name}</li>
          <li>Document No.: ${docNo}</li>
          <li>Date: ${docDate}</li>
          <li>${counterpartyLabel}: ${counterpartyName}</li>
          <li>Total Amount: ${amountLine}</li>
        </ul>
      </div>
      <p>
        <a href="${confirmationUrl}" style="display:inline-block;padding:12px 18px;background:#0f172a;color:#fff;text-decoration:none;border-radius:999px">
          Open Confirmation Page
        </a>
      </p>
      <p style="color:#6b7280">If you were not expecting this email, you can safely ignore it.</p>
    </div>
  `;

  let sendResult: Awaited<ReturnType<typeof sendResendEmail>>;

  try {
    sendResult = await sendResendEmail({
      to: approvalTask.customerEmail,
      subject: `${subjectTypeLabel} Confirmation Request - ${docNo}`,
      text,
      html,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Customer confirmation email failed.";

    await prisma.financeApprovalTask.update({
      where: { id: approvalTask.id },
      data: {
        lastDeliveryStatus: "FAILED",
        lastDeliveryError: message,
      },
    });

    throw error;
  }

  const now = new Date();

  await prisma.$transaction(async (tx) => {
    await tx.financeApprovalTask.update({
      where: { id: approvalTask.id },
      data: {
        sentCount: {
          increment: 1,
        },
        lastSentAt: now,
        lastDeliveryProvider:
          typeof sendResult?.provider === "string" ? sendResult.provider : null,
        lastDeliveryMessageId:
          typeof sendResult?.id === "string" ? sendResult.id : null,
        lastDeliveryStatus: "SENT",
        lastDeliveryEventType: "sent",
        lastDeliveryEventAt: now,
        lastDeliveryError: null,
      },
    });

    await tx.financeDocument.update({
      where: { id: input.documentId },
      data: {
        currentStep: "customer_confirmation_sent",
      },
    });
  });

  return {
    ...task,
    sendResult,
  };
}

function normalizeCustomerConfirmationDeliveryStatus(eventType: string) {
  switch (eventType) {
    case "email.sent":
    case "sent":
      return "SENT";
    case "email.delivered":
    case "delivered":
      return "DELIVERED";
    case "email.opened":
    case "opened":
      return "OPENED";
    case "email.clicked":
    case "clicked":
      return "CLICKED";
    case "email.bounced":
    case "bounced":
    case "email.complained":
    case "complained":
    case "email.delivery_delayed":
    case "delivery_delayed":
    case "email.failed":
    case "failed":
      return "FAILED";
    default:
      return "SENT";
  }
}

export async function recordCustomerConfirmationDeliveryEvent(input: {
  provider: string;
  messageId: string;
  eventType: string;
  occurredAt?: Date | null;
  errorMessage?: string | null;
}) {
  const approvalTask = await prisma.financeApprovalTask.findFirst({
    where: {
      approvalType: "CUSTOMER",
      lastDeliveryProvider: input.provider,
      lastDeliveryMessageId: input.messageId,
    },
    select: {
      id: true,
      documentId: true,
    },
  });

  if (!approvalTask) {
    return null;
  }

  const occurredAt = input.occurredAt || new Date();
  const nextStatus = normalizeCustomerConfirmationDeliveryStatus(input.eventType);

  return prisma.financeApprovalTask.update({
    where: { id: approvalTask.id },
    data: {
      lastDeliveryStatus: nextStatus,
      lastDeliveryEventType: input.eventType,
      lastDeliveryEventAt: occurredAt,
      lastDeliveryError: input.errorMessage || (nextStatus === "FAILED" ? "Delivery webhook reported a failure." : null),
    },
    select: {
      id: true,
      documentId: true,
      lastDeliveryStatus: true,
      lastDeliveryEventType: true,
      lastDeliveryEventAt: true,
      lastDeliveryError: true,
    },
  });
}
