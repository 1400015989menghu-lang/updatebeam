import { errorResponse } from "@/lib/api-helpers";
import { readFinanceUpload } from "@/lib/finance/storage";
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

  const document = await prisma.financeDocument.findFirst({
    where: {
      id: documentId,
      workspaceId: access.workspaceId,
    },
    select: {
      sourceFileName: true,
      sourceFileUrl: true,
      mimeType: true,
    },
  });

  if (!document) {
    return errorResponse("Document not found in this workspace.", 404);
  }

  const buffer = await readFinanceUpload(document.sourceFileUrl).catch(() => null);

  if (!buffer) {
    return errorResponse("Stored document file was not found.", 404);
  }

  return new Response(buffer, {
    status: 200,
    headers: {
      "Content-Type": document.mimeType || "application/pdf",
      "Content-Disposition": `inline; filename="${document.sourceFileName}"`,
      "Cache-Control": "no-store",
    },
  });
}
