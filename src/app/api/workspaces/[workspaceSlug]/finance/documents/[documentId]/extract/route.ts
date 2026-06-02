import { revalidatePath } from "next/cache";

import { errorResponse, jsonResponse } from "@/lib/api-helpers";
import { syncDocumentToCustomerInvoice } from "@/lib/finance/customerinvoice";
import {
  persistPurchasePayableExtraction,
  persistSalesReceivableExtraction,
} from "@/lib/finance/document-workflow";
import { extractFinancePdfWithJmrai } from "@/lib/finance/jmrai";
import { syncDocumentToPurchaseInvoice } from "@/lib/finance/purchaseinvoice";
import { readFinanceUploadBytes } from "@/lib/finance/storage";
import { prisma } from "@/lib/prisma";
import { getWorkspaceAccessContext } from "@/lib/workspaces";

export const runtime = "nodejs";

export async function POST(
  _request: Request,
  {
    params,
  }: {
    params: Promise<{ workspaceSlug: string; documentId: string }>;
  },
) {
  const { workspaceSlug, documentId } = await params;
  const access = await getWorkspaceAccessContext(workspaceSlug);

  if (!access) {
    return errorResponse("Authentication required.", 401);
  }

  const document = await prisma.financeDocument.findFirst({
    where: {
      id: documentId,
      workspaceId: access.workspaceId,
    },
  });

  if (!document) {
    return errorResponse("Document not found in this workspace.", 404);
  }

  const profile = await prisma.financeCompanyProfile.findUnique({
    where: { workspaceId: access.workspaceId },
  });

    await prisma.financeDocument.update({
      where: { id: documentId },
      data: {
        status: "EXTRACTING",
        currentStep: "running_ai_extraction",
      },
    });

  try {
    const fileBytes = await readFinanceUploadBytes(document.sourceFileUrl);
    const extraction = await extractFinancePdfWithJmrai({
      fileBytes,
      filename: document.sourceFileName,
      workspaceCompanyName: profile?.companyName || null,
      workspaceCompanyTaxNo: profile?.taxNo || null,
    });
    const extractionResult =
      document.documentType === "PURCHASE_INVOICE"
        ? await persistPurchasePayableExtraction({
            workspaceId: access.workspaceId,
            documentId,
            extraction,
            modelName: process.env.JMRAI_MODEL || "gpt-5.5",
          })
        : await persistSalesReceivableExtraction({
            workspaceId: access.workspaceId,
            documentId,
            extraction,
            modelName: process.env.JMRAI_MODEL || "gpt-5.5",
          });
    let autoSyncResult:
      | Awaited<ReturnType<typeof syncDocumentToCustomerInvoice>>
      | Awaited<ReturnType<typeof syncDocumentToPurchaseInvoice>>
      | null = null;

    if (
      extractionResult.businessConfirmed &&
      extractionResult.assessment.syncDecision === "AUTO_SYNC"
    ) {
      autoSyncResult =
        document.documentType === "PURCHASE_INVOICE"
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
      extraction,
      counterpartyMatch: {
        workspaceCompanyMatch: extractionResult.workspaceCompanyMatch,
        counterpartyName: extractionResult.counterpartyName,
        counterpartyTaxNo: extractionResult.counterpartyTaxNo,
        selectedContactId: extractionResult.selectedContact?.id || null,
        candidateCount: extractionResult.candidates.length,
        reason: extractionResult.reason,
      },
      riskAssessment: extractionResult.assessment,
      autoSyncResult: autoSyncResult
        ? {
            sqlDocNo: autoSyncResult.sqlDocNo,
            sqlDocKey: autoSyncResult.sqlDocKey,
          }
        : null,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to extract document.";

    const latest = await prisma.financeDocument.findUnique({
      where: { id: documentId },
      select: { status: true },
    });

    if (latest?.status === "EXTRACTING") {
      await prisma.financeDocument.update({
        where: { id: documentId },
        data: {
          status: "DRAFT",
          currentStep: "extract_failed",
        },
      });
    }

    return errorResponse(message, 400);
  }
}
