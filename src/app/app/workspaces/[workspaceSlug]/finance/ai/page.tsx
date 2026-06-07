import { getWorkspaceAutomationPolicy } from "@/lib/finance/automation-policy";
import { FinanceAiQueryClient } from "@/components/finance/ai-query-client";
import { prisma } from "@/lib/prisma";
import { requireWorkspaceAccess } from "@/lib/workspaces";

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

function parseCitationsJson(value: string | null | undefined) {
  if (!value) {
    return {
      title: null,
      citations: [] as Citation[],
    };
  }

  try {
    const parsed = JSON.parse(value) as {
      title?: string | null;
      citations?: Citation[];
    };

    return {
      title: typeof parsed.title === "string" ? parsed.title : null,
      citations: Array.isArray(parsed.citations) ? parsed.citations : [],
    };
  } catch {
    return {
      title: null,
      citations: [] as Citation[],
    };
  }
}

export default async function FinanceAiPage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceSlug: string }>;
  searchParams?: Promise<{
    session?: string;
    focusDocument?: string;
    returnTo?: string;
    returnLabel?: string;
  }>;
}) {
  const { workspaceSlug } = await params;
  const resolvedSearchParams = (await searchParams) || {};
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
    callbackUrl: `/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance/ai`,
  });

  const sessions = await prisma.financeAiChatSession.findMany({
    where: {
      workspaceId: access.workspaceId,
    },
    orderBy: { updatedAt: "desc" },
    take: 20,
    select: {
      id: true,
      title: true,
      updatedAt: true,
    },
  });

  const selectedSessionId =
    resolvedSearchParams.session && sessions.some((row) => row.id === resolvedSearchParams.session)
      ? resolvedSearchParams.session
      : sessions[0]?.id || null;
  const selectedSession = selectedSessionId
    ? await prisma.financeAiChatSession.findFirst({
        where: {
          id: selectedSessionId,
          workspaceId: access.workspaceId,
        },
        include: {
          messages: {
            orderBy: { createdAt: "asc" },
          },
        },
      })
    : null;
  const recentDocuments = await prisma.financeDocument.findMany({
    where: {
      workspaceId: access.workspaceId,
    },
    orderBy: { updatedAt: "desc" },
    take: 12,
    include: {
      header: {
        include: {
          partyContact: {
            select: {
              code: true,
              name: true,
            },
          },
        },
      },
      extractions: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: {
          confidenceScore: true,
        },
      },
      approvals: {
        where: {
          approvalType: "CUSTOMER",
        },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: {
          status: true,
          sentCount: true,
          lastSentAt: true,
          lastDeliveryStatus: true,
        },
      },
    },
  });
  const contactOptions = await prisma.financeContact.findMany({
    where: {
      workspaceId: access.workspaceId,
      active: true,
      contactType: {
        in: ["CUSTOMER", "SUPPLIER"],
      },
    },
    orderBy: [{ contactType: "asc" }, { code: "asc" }],
    select: {
      id: true,
      code: true,
      name: true,
      contactType: true,
    },
  });
  const focusedDocumentId =
    resolvedSearchParams.focusDocument &&
    recentDocuments.some((row) => row.id === resolvedSearchParams.focusDocument)
      ? resolvedSearchParams.focusDocument
      : recentDocuments[0]?.id || null;
  const focusedDocument = focusedDocumentId
    ? recentDocuments.find((row) => row.id === focusedDocumentId) || null
    : null;
  const policy = await getWorkspaceAutomationPolicy(access.workspaceId);
  const [
    pendingBusinessCount,
    pendingInternalCount,
    pendingCustomerCount,
    syncedCount,
    failedCount,
  ] = await Promise.all([
    prisma.financeDocument.count({
      where: {
        workspaceId: access.workspaceId,
        status: "REQUIRES_BUSINESS_CONFIRMATION",
      },
    }),
    prisma.financeDocument.count({
      where: {
        workspaceId: access.workspaceId,
        status: "PENDING_INTERNAL_REVIEW",
      },
    }),
    prisma.financeDocument.count({
      where: {
        workspaceId: access.workspaceId,
        status: "PENDING_CUSTOMER_CONFIRMATION",
      },
    }),
    prisma.financeDocument.count({
      where: {
        workspaceId: access.workspaceId,
        status: "SYNCED",
      },
    }),
    prisma.financeDocument.count({
      where: {
        workspaceId: access.workspaceId,
        status: "SYNC_FAILED",
      },
    }),
  ]);

  return (
    <FinanceAiQueryClient
      workspaceSlug={workspaceSlug}
      sessions={sessions.map((session) => ({
        id: session.id,
        title: session.title,
        updatedAt: session.updatedAt.toISOString(),
      }))}
      selectedSessionId={selectedSessionId}
      focusedDocumentId={focusedDocumentId}
      focusedDocument={
        focusedDocument
          ? {
              id: focusedDocument.id,
              sourceFileName: focusedDocument.sourceFileName,
              documentType: focusedDocument.documentType,
              status: focusedDocument.status,
              updatedAt: focusedDocument.updatedAt.toISOString(),
              currentStep: focusedDocument.currentStep || "",
              confidenceScore:
                focusedDocument.extractions[0]?.confidenceScore ?? null,
              counterpartyCode:
                focusedDocument.header?.partyContact?.code || null,
              counterpartyName:
                focusedDocument.header?.partyContact?.name || null,
              resolvedSqlObjectType:
                focusedDocument.header?.resolvedSqlObjectType || null,
              riskLevel: focusedDocument.header?.riskLevel || null,
              syncDecision: focusedDocument.header?.syncDecision || null,
              customerConfirmationStatus:
                focusedDocument.approvals[0]?.status || null,
              customerConfirmationSentCount:
                focusedDocument.approvals[0]?.sentCount || 0,
              customerConfirmationLastSentAt:
                focusedDocument.approvals[0]?.lastSentAt?.toISOString() || null,
              customerConfirmationLastDeliveryStatus:
                focusedDocument.approvals[0]?.lastDeliveryStatus || null,
            }
          : null
      }
      recentDocuments={recentDocuments.map((document) => ({
        id: document.id,
        sourceFileName: document.sourceFileName,
        documentType: document.documentType,
        status: document.status,
        updatedAt: document.updatedAt.toISOString(),
        confidenceScore: document.extractions[0]?.confidenceScore ?? null,
        counterpartyCode: document.header?.partyContact?.code || null,
        counterpartyName: document.header?.partyContact?.name || null,
        customerConfirmationStatus: document.approvals[0]?.status || null,
        customerConfirmationSentCount: document.approvals[0]?.sentCount || 0,
        customerConfirmationLastSentAt:
          document.approvals[0]?.lastSentAt?.toISOString() || null,
        customerConfirmationLastDeliveryStatus:
          document.approvals[0]?.lastDeliveryStatus || null,
      }))}
      contactOptions={contactOptions}
      policySummary={{
        normalRequiresAccountantConfirmation:
          policy.normalRequiresAccountantConfirmation,
        highRiskRequiresConfirmation: policy.highRiskRequiresConfirmation,
        highRiskConfirmationMode: policy.highRiskConfirmationMode,
        highAmountThreshold: policy.highAmountThreshold,
        lowConfidenceThreshold: policy.lowConfidenceThreshold,
      }}
      queueSummary={{
        pendingBusinessCount,
        pendingInternalCount,
        pendingCustomerCount,
        syncedCount,
        failedCount,
      }}
      returnTo={returnTo}
      returnLabel={returnLabel}
      initialMessages={
        selectedSession?.messages.map((message) => {
          const citationsPayload = parseCitationsJson(message.citationsJson);

          return {
            id: message.id,
            role: message.role,
            content: message.content,
            createdAt: message.createdAt.toISOString(),
            title: citationsPayload.title,
            citations: citationsPayload.citations,
          };
        }) || []
      }
    />
  );
}
