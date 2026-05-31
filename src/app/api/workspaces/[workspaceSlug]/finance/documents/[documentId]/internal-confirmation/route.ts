import { revalidatePath } from "next/cache";
import { z } from "zod";

import { errorResponse, jsonResponse } from "@/lib/api-helpers";
import { syncConfirmedDocumentToSql } from "@/lib/finance/customer-confirmation";
import { prisma } from "@/lib/prisma";
import { getWorkspaceAccessContext } from "@/lib/workspaces";

export const runtime = "nodejs";

const payloadSchema = z.object({
  mode: z.enum(["ACCOUNTANT", "CUSTOMER"]),
});

export async function POST(
  request: Request,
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

  const parsed = payloadSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return errorResponse("Invalid confirmation payload.", 400);
  }

  const document = await prisma.financeDocument.findFirst({
    where: {
      id: documentId,
      workspaceId: access.workspaceId,
    },
    include: {
      header: true,
    },
  });

  if (!document || !document.header) {
    return errorResponse("Document not found in this workspace.", 404);
  }

  if (document.header.businessConfirmationStatus !== "CONFIRMED") {
    return errorResponse(
      "Business confirmation is still required before sync confirmation.",
      400,
    );
  }

  if (
    document.header.syncDecision === "AUTO_SYNC" &&
    parsed.data.mode !== "ACCOUNTANT"
  ) {
    return errorResponse("Auto-sync documents do not require manual customer confirmation.", 400);
  }

  if (
    document.header.syncDecision === "REQUIRES_ACCOUNTANT_CONFIRMATION" &&
    parsed.data.mode !== "ACCOUNTANT"
  ) {
    return errorResponse("This document requires accountant confirmation only.", 400);
  }

  const now = new Date();

  await prisma.$transaction(async (tx) => {
    await tx.financeDocumentHeader.update({
      where: { documentId },
      data:
        parsed.data.mode === "ACCOUNTANT"
          ? {
              accountantConfirmedByUserId: access.userId,
              accountantConfirmedAt: now,
              finalConfirmationMode: "ACCOUNTANT",
            }
          : {
              customerConfirmedByUserId: access.userId,
              customerConfirmedAt: now,
              finalConfirmationMode: "CUSTOMER",
            },
    });

    await tx.financeApprovalTask.updateMany({
      where: {
        documentId,
        approvalType: "CUSTOMER",
        status: "PENDING",
      },
      data:
        parsed.data.mode === "CUSTOMER"
          ? {
              status: "APPROVED",
              decision: "approved_by_internal_user",
              decidedAt: now,
            }
          : {
              status: "REJECTED",
              decision: "closed_after_accountant_confirmation",
              decidedAt: now,
            },
    });

    await tx.financeDocument.update({
      where: { id: documentId },
      data: {
        status: "APPROVED",
        currentStep:
          parsed.data.mode === "ACCOUNTANT"
            ? "accountant_confirmed"
            : "customer_confirmed",
      },
    });
  });

  let syncResult: Awaited<ReturnType<typeof syncConfirmedDocumentToSql>> | null = null;
  let syncError: string | null = null;

  try {
    syncResult = await syncConfirmedDocumentToSql({
      workspaceId: access.workspaceId,
      documentId,
    });
  } catch (error) {
    syncError =
      error instanceof Error ? error.message : "Failed to sync approved document to SQL.";
  }

  revalidatePath(`/app/workspaces/${workspaceSlug}/finance/documents`);
  revalidatePath(`/app/workspaces/${workspaceSlug}/finance/documents/${documentId}`);
  revalidatePath(`/app/workspaces/${workspaceSlug}/finance/reviews`);
  revalidatePath(`/app/workspaces/${workspaceSlug}/finance/ai`);
  revalidatePath(`/app/workspaces/${workspaceSlug}/finance/sync-jobs`);

  return jsonResponse({
    ok: true,
    syncResult: syncResult
      ? {
          sqlDocNo: syncResult.sqlDocNo,
          sqlDocKey: syncResult.sqlDocKey,
        }
      : null,
    syncError,
  });
}
