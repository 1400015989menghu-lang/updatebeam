import { DocumentDetailClient } from "@/components/finance/document-detail-client";
import { buildFinanceCustomerConfirmationUrl } from "@/lib/finance/customer-confirmation";
import { getLatestCustomerInvoiceSyncResult } from "@/lib/finance/customerinvoice";
import { getLatestPurchaseInvoiceSyncResult } from "@/lib/finance/purchaseinvoice";
import { prisma } from "@/lib/prisma";
import { requireWorkspaceAccess } from "@/lib/workspaces";

function decimalString(value: unknown) {
  if (value === null || value === undefined) {
    return "";
  }

  return String(value);
}

function dateInputValue(value: Date | null | undefined) {
  return value ? value.toISOString().slice(0, 10) : "";
}

function parseJson<T>(value: string | null | undefined, fallback: T) {
  if (!value) {
    return fallback;
  }

  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export default async function FinanceDocumentDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceSlug: string; documentId: string }>;
  searchParams?: Promise<{
    issue?: string;
    returnTo?: string;
    returnLabel?: string;
  }>;
}) {
  const { workspaceSlug, documentId } = await params;
  const resolvedSearchParams = (await searchParams) || {};
  const detailIssue =
    typeof resolvedSearchParams.issue === "string"
      ? resolvedSearchParams.issue
      : null;
  const returnTo =
    typeof resolvedSearchParams.returnTo === "string"
      ? resolvedSearchParams.returnTo
      : null;
  const returnLabel =
    typeof resolvedSearchParams.returnLabel === "string"
      ? resolvedSearchParams.returnLabel
      : null;
  const access = await requireWorkspaceAccess({
    workspaceSlug,
    callbackUrl: `/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance/documents/${encodeURIComponent(documentId)}`,
  });

  const document = await prisma.financeDocument.findFirst({
    where: {
      id: documentId,
      workspaceId: access.workspaceId,
    },
    include: {
      header: true,
      lineItems: {
        orderBy: { seq: "asc" },
      },
      extractions: {
        orderBy: { createdAt: "desc" },
        take: 1,
      },
      approvals: {
        where: {
          approvalType: "CUSTOMER",
        },
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
  });

  if (!document) {
    return (
      <section className="rounded-[1.75rem] border border-dashed border-slate-300 bg-slate-50/80 px-4 py-16 text-center text-sm text-slate-500">
        Document not found in this workspace.
      </section>
    );
  }

  const counterpartyContactType =
    document.documentType === "PURCHASE_INVOICE" ? "SUPPLIER" : "CUSTOMER";
  const counterparties = await prisma.financeContact.findMany({
    where: {
      workspaceId: access.workspaceId,
      contactType: counterpartyContactType,
      active: true,
    },
    orderBy: [{ name: "asc" }],
    select: {
      id: true,
      code: true,
      name: true,
      taxNo: true,
    },
    take: 300,
  });

  const latestExtraction = document.extractions[0] || null;
  const latestSyncResult =
    document.documentType === "PURCHASE_INVOICE"
      ? await getLatestPurchaseInvoiceSyncResult({
          workspaceId: access.workspaceId,
          documentId,
        }).catch(() => null)
      : await getLatestCustomerInvoiceSyncResult({
          workspaceId: access.workspaceId,
          documentId,
        }).catch(() => null);

  return (
    <DocumentDetailClient
      workspaceSlug={workspaceSlug}
      documentId={document.id}
      documentType={document.documentType}
      fileUrl={`/api/workspaces/${encodeURIComponent(workspaceSlug)}/finance/documents/${encodeURIComponent(document.id)}/file`}
      sourceFileName={document.sourceFileName}
      documentStatus={document.status}
      businessConfirmationStatus={
        document.header?.businessConfirmationStatus || "PENDING"
      }
      header={{
        partyContactId: document.header?.partyContactId || "",
        docNo: document.header?.docNo || "",
        docDate: dateInputValue(document.header?.docDate),
        currencyCode: document.header?.currencyCode || "",
        description: document.header?.description || "",
        subtotalAmount: decimalString(document.header?.subtotalAmount),
        taxAmount: decimalString(document.header?.taxAmount),
        totalAmount: decimalString(document.header?.totalAmount),
        resolvedSqlObjectType:
          document.header?.resolvedSqlObjectType ||
          (document.documentType === "PURCHASE_INVOICE"
            ? "SUPPLIERINVOICE"
            : "CUSTOMERINVOICE"),
        riskLevel: document.header?.riskLevel || "NORMAL",
        syncDecision:
          document.header?.syncDecision || "REQUIRES_ACCOUNTANT_CONFIRMATION",
        syncDecisionPolicySnapshot:
          parseJson<Record<string, unknown>>(
            document.header?.syncDecisionPolicySnapshotJson,
            {},
          ),
        accountantConfirmedAt: document.header?.accountantConfirmedAt
          ? document.header.accountantConfirmedAt.toISOString()
          : "",
        customerConfirmedAt: document.header?.customerConfirmedAt
          ? document.header.customerConfirmedAt.toISOString()
          : "",
      }}
      extraction={
        latestExtraction
          ? {
              confidenceScore: latestExtraction.confidenceScore,
              riskFlags: parseJson<string[]>(latestExtraction.riskFlagsJson, []),
              persistedRiskFlags: parseJson<string[]>(
                document.header?.riskReasonsJson,
                [],
              ),
              structuredJson: parseJson<unknown>(
                latestExtraction.structuredJson,
                {},
              ),
            }
          : null
      }
      counterparties={counterparties}
      lineItems={document.lineItems.map((line) => ({
        seq: line.seq,
        itemCode: line.itemCode || "",
        description: line.description || "",
        qty: decimalString(line.qty),
        unitPrice: decimalString(line.unitPrice),
        amount: decimalString(line.amount),
        taxCode: line.taxCode || "",
        taxRateText: line.taxRateText || "",
        accountCode: line.accountCode || "",
      }))}
      customerConfirmationTask={
        document.approvals[0]
          ? {
              status: document.approvals[0].status,
              customerEmail: document.approvals[0].customerEmail,
              sentCount: document.approvals[0].sentCount,
              lastSentAt: document.approvals[0].lastSentAt
                ? document.approvals[0].lastSentAt.toISOString()
                : "",
              lastDeliveryStatus: document.approvals[0].lastDeliveryStatus,
              lastDeliveryError: document.approvals[0].lastDeliveryError,
              decision: document.approvals[0].decision,
              comment: document.approvals[0].comment,
              decidedAt: document.approvals[0].decidedAt
                ? document.approvals[0].decidedAt.toISOString()
                : "",
              confirmationUrl: document.approvals[0].customerToken
                ? buildFinanceCustomerConfirmationUrl(
                    document.approvals[0].customerToken,
                  )
                : "",
            }
          : null
      }
      latestSyncResult={
        latestSyncResult ? JSON.parse(JSON.stringify(latestSyncResult)) : null
      }
      detailIssue={detailIssue}
      returnTo={returnTo}
      returnLabel={returnLabel}
    />
  );
}
