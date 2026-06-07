import { revalidatePath } from "next/cache";
import { z } from "zod";

import { errorResponse, jsonResponse } from "@/lib/api-helpers";
import {
  buildSyncDecisionAssessment,
  getWorkspaceAutomationPolicy,
} from "@/lib/finance/automation-policy";
import { syncDocumentToCustomerInvoice } from "@/lib/finance/customerinvoice";
import { syncDocumentToPurchaseInvoice } from "@/lib/finance/purchaseinvoice";
import type { FinanceExtractionResult } from "@/lib/finance/jmrai";
import {
  isPurchaseSideResolvedSqlObjectType,
  parseFinanceResolvedSqlObjectType,
} from "@/lib/finance/sql-object";
import { prisma } from "@/lib/prisma";
import { getWorkspaceAccessContext } from "@/lib/workspaces";

export const runtime = "nodejs";

function parseExtraction(value: string | null | undefined) {
  if (!value) {
    return null;
  }

  try {
    return JSON.parse(value) as FinanceExtractionResult;
  } catch {
    return null;
  }
}

const payloadSchema = z.object({
  resolvedSqlObjectType: z.string().trim().min(1),
  businessDirection: z.enum([
    "SALES_RECEIVABLE",
    "PURCHASE_PAYABLE",
    "CASH_RECEIPT",
    "CASH_PAYMENT",
    "ADJUSTMENT",
    "UNKNOWN",
  ]),
  counterpartyRole: z.enum(["CUSTOMER", "SUPPLIER", "BOTH", "UNKNOWN"]),
  partyContactId: z.string().trim().min(1).optional(),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ workspaceSlug: string; documentId: string }> },
) {
  const { workspaceSlug, documentId } = await params;
  const access = await getWorkspaceAccessContext(workspaceSlug);

  if (!access) {
    return errorResponse("Authentication required.", 401);
  }

  const parsed = payloadSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return errorResponse("Invalid business confirmation payload.", 400);
  }

  const normalizedResolvedSqlObjectType =
    parseFinanceResolvedSqlObjectType(parsed.data.resolvedSqlObjectType);

  if (!normalizedResolvedSqlObjectType) {
    return errorResponse("Unsupported SQL object type for business confirmation.", 400);
  }

  const document = await prisma.financeDocument.findFirst({
    where: {
      id: documentId,
      workspaceId: access.workspaceId,
    },
    include: {
      extractions: {
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
  });

  if (!document) {
    return errorResponse("Document not found in this workspace.", 404);
  }

  const selectedContact = parsed.data.partyContactId
    ? await prisma.financeContact.findFirst({
        where: {
          id: parsed.data.partyContactId,
          workspaceId: access.workspaceId,
          active: true,
        },
      })
    : null;
  const extraction = parseExtraction(document.extractions[0]?.structuredJson);

  if (!extraction) {
    return errorResponse("No extraction result was found for this document.", 400);
  }

  const policy = await getWorkspaceAutomationPolicy(access.workspaceId);
  const assessment = buildSyncDecisionAssessment({
    policy,
    extraction,
    selectedContact,
    workspaceCompanyMatch:
      extraction.workspace_company_match === "unknown"
        ? document.documentType === "PURCHASE_INVOICE"
          ? "buyer"
          : "seller"
        : extraction.workspace_company_match,
  });

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.financeDocumentHeader.upsert({
      where: { documentId },
      create: {
        documentId,
        partyContactId: parsed.data.partyContactId || null,
        resolvedSqlObjectType: normalizedResolvedSqlObjectType,
        businessDirection: parsed.data.businessDirection,
        counterpartyRole: parsed.data.counterpartyRole,
        businessConfirmationStatus: "CONFIRMED",
        businessConfirmedByUserId: access.userId,
        businessConfirmedAt: now,
        riskLevel: assessment.riskLevel,
        riskReasonsJson: JSON.stringify(assessment.riskReasons),
        syncDecision: assessment.syncDecision,
        syncDecisionPolicySnapshotJson: JSON.stringify(assessment.policySnapshot),
      },
      update: {
        partyContactId: parsed.data.partyContactId || null,
        resolvedSqlObjectType: normalizedResolvedSqlObjectType,
        businessDirection: parsed.data.businessDirection,
        counterpartyRole: parsed.data.counterpartyRole,
        businessConfirmationStatus: "CONFIRMED",
        businessConfirmedByUserId: access.userId,
        businessConfirmedAt: now,
        riskLevel: assessment.riskLevel,
        riskReasonsJson: JSON.stringify(assessment.riskReasons),
        syncDecision: assessment.syncDecision,
        syncDecisionPolicySnapshotJson: JSON.stringify(assessment.policySnapshot),
      },
    });

    await tx.financeDocument.update({
      where: { id: documentId },
      data: {
        status:
          assessment.syncDecision === "AUTO_SYNC"
            ? "APPROVED"
            : "PENDING_INTERNAL_REVIEW",
        currentStep:
          assessment.syncDecision === "AUTO_SYNC"
            ? "ready_for_auto_sync"
            : "awaiting_sync_confirmation",
      },
    });
  });

  let autoSyncResult:
    | Awaited<ReturnType<typeof syncDocumentToCustomerInvoice>>
    | Awaited<ReturnType<typeof syncDocumentToPurchaseInvoice>>
    | null = null;

  if (assessment.syncDecision === "AUTO_SYNC") {
    autoSyncResult =
      isPurchaseSideResolvedSqlObjectType(normalizedResolvedSqlObjectType)
        ? await syncDocumentToPurchaseInvoice({
            workspaceId: access.workspaceId,
            documentId,
          })
        : await syncDocumentToCustomerInvoice({
            workspaceId: access.workspaceId,
            documentId,
          });
  }

  revalidatePath(`/app/workspaces/${workspaceSlug}/finance/documents`);
  revalidatePath(`/app/workspaces/${workspaceSlug}/finance/documents/${documentId}`);
  revalidatePath(`/app/workspaces/${workspaceSlug}/finance/reviews`);

  return jsonResponse({
    ok: true,
    assessment,
    autoSyncResult: autoSyncResult
      ? {
          sqlDocNo: autoSyncResult.sqlDocNo,
          sqlDocKey: autoSyncResult.sqlDocKey,
        }
      : null,
  });
}
