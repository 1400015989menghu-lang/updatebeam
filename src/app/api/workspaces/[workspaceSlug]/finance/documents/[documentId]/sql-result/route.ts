import { errorResponse, jsonResponse } from "@/lib/api-helpers";
import { getLatestCustomerInvoiceSyncResult } from "@/lib/finance/customerinvoice";
import { getLatestPurchaseInvoiceSyncResult } from "@/lib/finance/purchaseinvoice";
import { isPurchaseSideResolvedSqlObjectType } from "@/lib/finance/sql-object";
import { prisma } from "@/lib/prisma";
import { getWorkspaceAccessContext } from "@/lib/workspaces";

export const runtime = "nodejs";

export async function GET(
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

    if (!document) {
      return errorResponse("Document not found in this workspace.", 404);
    }

    const result =
      isPurchaseSideResolvedSqlObjectType(document.header?.resolvedSqlObjectType)
        ? await getLatestPurchaseInvoiceSyncResult({
            workspaceId: access.workspaceId,
            documentId,
          })
        : await getLatestCustomerInvoiceSyncResult({
            workspaceId: access.workspaceId,
            documentId,
          });
    return jsonResponse({ ok: true, result });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load SQL sync result.";
    return errorResponse(message, 400);
  }
}
