import { revalidatePath } from "next/cache";
import { z } from "zod";

import { errorResponse, jsonResponse } from "@/lib/api-helpers";
import {
  loadCustomerConfirmationPreview,
  syncConfirmedDocumentToSql,
} from "@/lib/finance/customer-confirmation";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

const payloadSchema = z.object({
  token: z.string().trim().min(12),
  decision: z.enum(["APPROVE", "REJECT"]),
  comment: z.string().trim().max(2000).optional().or(z.literal("")),
});

export async function POST(request: Request) {
  const parsed = payloadSchema.safeParse(await request.json().catch(() => ({})));

  if (!parsed.success) {
    return errorResponse("Invalid customer confirmation payload.", 400);
  }

  const approvalTask = await loadCustomerConfirmationPreview(parsed.data.token);

  if (!approvalTask || approvalTask.approvalType !== "CUSTOMER") {
    return errorResponse("Customer confirmation token is invalid.", 404);
  }

  const workspaceSlug = approvalTask.document.workspace.slug;
  const documentId = approvalTask.document.id;
  const workspaceId = approvalTask.document.workspaceId;
  const now = new Date();

  if (approvalTask.status !== "PENDING") {
    return jsonResponse({
      ok: true,
      alreadyProcessed: true,
      status: approvalTask.status,
    });
  }

  if (parsed.data.decision === "REJECT") {
    await prisma.$transaction(async (tx) => {
      await tx.financeApprovalTask.update({
        where: { id: approvalTask.id },
        data: {
          status: "REJECTED",
          decision: "rejected_by_customer",
          comment: parsed.data.comment || null,
          decidedAt: now,
        },
      });

      await tx.financeDocument.update({
        where: { id: documentId },
        data: {
          status: "REJECTED",
          currentStep: "customer_rejected",
        },
      });
    });

    revalidatePath(`/finance/customer-confirm?token=${encodeURIComponent(parsed.data.token)}`);
    revalidatePath(`/app/workspaces/${workspaceSlug}/finance/documents`);
    revalidatePath(`/app/workspaces/${workspaceSlug}/finance/documents/${documentId}`);
    revalidatePath(`/app/workspaces/${workspaceSlug}/finance/reviews`);
    revalidatePath(`/app/workspaces/${workspaceSlug}/finance/ai`);

    return jsonResponse({
      ok: true,
      status: "REJECTED",
    });
  }

  await prisma.$transaction(async (tx) => {
    await tx.financeApprovalTask.update({
      where: { id: approvalTask.id },
      data: {
        status: "APPROVED",
        decision: "approved_by_customer",
        comment: parsed.data.comment || null,
        decidedAt: now,
      },
    });

    await tx.financeDocumentHeader.update({
      where: { documentId },
      data: {
        customerConfirmedByUserId: null,
        customerConfirmedAt: now,
        finalConfirmationMode: "CUSTOMER",
      },
    });

    await tx.financeDocument.update({
      where: { id: documentId },
      data: {
        status: "APPROVED",
        currentStep: "customer_confirmed",
      },
    });
  });

  let syncResult: Awaited<ReturnType<typeof syncConfirmedDocumentToSql>> | null = null;
  let syncError: string | null = null;

  try {
    syncResult = await syncConfirmedDocumentToSql({
      workspaceId,
      documentId,
    });
  } catch (error) {
    syncError =
      error instanceof Error ? error.message : "Failed to sync approved document to SQL.";
  }

  revalidatePath(`/finance/customer-confirm?token=${encodeURIComponent(parsed.data.token)}`);
  revalidatePath(`/app/workspaces/${workspaceSlug}/finance/documents`);
  revalidatePath(`/app/workspaces/${workspaceSlug}/finance/documents/${documentId}`);
  revalidatePath(`/app/workspaces/${workspaceSlug}/finance/reviews`);
  revalidatePath(`/app/workspaces/${workspaceSlug}/finance/ai`);
  revalidatePath(`/app/workspaces/${workspaceSlug}/finance/sync-jobs`);

  return jsonResponse({
    ok: true,
    status: "APPROVED",
    syncResult: syncResult
      ? {
          sqlDocNo: syncResult.sqlDocNo,
          sqlDocKey: syncResult.sqlDocKey,
        }
      : null,
    syncError,
  });
}
