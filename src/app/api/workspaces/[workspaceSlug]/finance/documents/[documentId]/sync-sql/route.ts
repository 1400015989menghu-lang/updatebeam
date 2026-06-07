import { revalidatePath } from "next/cache";

import { errorResponse, jsonResponse } from "@/lib/api-helpers";
import { syncDocumentToCustomerInvoice } from "@/lib/finance/customerinvoice";
import { syncDocumentToPurchaseInvoice } from "@/lib/finance/purchaseinvoice";
import { isPurchaseSideResolvedSqlObjectType } from "@/lib/finance/sql-object";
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

  try {
    const document = await prisma.financeDocument.findFirst({
      where: {
        id: documentId,
        workspaceId: access.workspaceId,
      },
      include: {
        header: true,
      },
    });

    if (!document || !document.header?.resolvedSqlObjectType) {
      return errorResponse("Document or SQL object confirmation not found.", 404);
    }

    const result =
      isPurchaseSideResolvedSqlObjectType(document.header.resolvedSqlObjectType)
        ? await syncDocumentToPurchaseInvoice({
            workspaceId: access.workspaceId,
            documentId,
          })
        : await syncDocumentToCustomerInvoice({
            workspaceId: access.workspaceId,
            documentId,
          });

    revalidatePath(`/app/workspaces/${workspaceSlug}/finance/documents`);
    revalidatePath(`/app/workspaces/${workspaceSlug}/finance/documents/${documentId}`);
    revalidatePath(`/app/workspaces/${workspaceSlug}/finance/sync-jobs`);

    return jsonResponse({
      ok: true,
      result: {
        sqlDocNo: result.sqlDocNo,
        sqlDocKey: result.sqlDocKey,
        postResponse: result.postResponse,
        verifyResponse: result.verifyResponse,
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to sync SQL customerinvoice.";
    return errorResponse(message, 400);
  }
}
