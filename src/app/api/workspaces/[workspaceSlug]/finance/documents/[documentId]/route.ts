import { revalidatePath } from "next/cache";
import { z } from "zod";

import { errorResponse, jsonResponse } from "@/lib/api-helpers";
import { updateSalesReceivableDocumentDraft } from "@/lib/finance/document-workflow";
import { parseEditableFinanceResolvedSqlObjectType } from "@/lib/finance/sql-object";
import { getWorkspaceAccessContext } from "@/lib/workspaces";

export const runtime = "nodejs";

const lineItemSchema = z.object({
  seq: z.number().int().positive(),
  itemCode: z.string().trim().optional().nullable(),
  description: z.string().trim().optional().nullable(),
  qty: z.number().optional().nullable(),
  unitPrice: z.number().optional().nullable(),
  amount: z.number().optional().nullable(),
  taxCode: z.string().trim().optional().nullable(),
  taxRateText: z.string().trim().optional().nullable(),
  accountCode: z.string().trim().optional().nullable(),
});

const payloadSchema = z.object({
  partyContactId: z.string().trim().optional().nullable(),
  resolvedSqlObjectType: z.string().trim().optional().nullable(),
  docNo: z.string().trim().optional().nullable(),
  docDate: z.string().trim().optional().nullable(),
  currencyCode: z.string().trim().optional().nullable(),
  description: z.string().trim().optional().nullable(),
  subtotalAmount: z.number().optional().nullable(),
  taxAmount: z.number().optional().nullable(),
  totalAmount: z.number().optional().nullable(),
  lineItems: z.array(lineItemSchema).default([]),
});

export async function PATCH(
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
    return errorResponse("Invalid document draft payload.", 400);
  }

  try {
    const normalizedResolvedSqlObjectType: "CUSTOMERINVOICE" | "SUPPLIERINVOICE" | null =
      parseEditableFinanceResolvedSqlObjectType(
        parsed.data.resolvedSqlObjectType,
      );

    if (
      parsed.data.resolvedSqlObjectType !== undefined &&
      parsed.data.resolvedSqlObjectType !== null &&
      parsed.data.resolvedSqlObjectType !== "" &&
      !normalizedResolvedSqlObjectType
    ) {
      return errorResponse("Unsupported SQL object type for document draft.", 400);
    }

    await updateSalesReceivableDocumentDraft({
      workspaceId: access.workspaceId,
      documentId,
      payload: {
        ...parsed.data,
        resolvedSqlObjectType: normalizedResolvedSqlObjectType,
      },
    });

    revalidatePath(`/app/workspaces/${workspaceSlug}/finance/documents`);
    revalidatePath(`/app/workspaces/${workspaceSlug}/finance/documents/${documentId}`);

    return jsonResponse({ ok: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to save document draft.";
    return errorResponse(message, 400);
  }
}
