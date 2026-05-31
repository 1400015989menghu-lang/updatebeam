import { revalidatePath } from "next/cache";

import { errorResponse, jsonResponse } from "@/lib/api-helpers";
import { saveFinancePdfUpload } from "@/lib/finance/storage";
import { prisma } from "@/lib/prisma";
import { getWorkspaceAccessContext } from "@/lib/workspaces";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ workspaceSlug: string }> },
) {
  const { workspaceSlug } = await params;
  const access = await getWorkspaceAccessContext(workspaceSlug);

  if (!access) {
    return errorResponse("Authentication required.", 401);
  }

  const formData = await request.formData().catch(() => null);
  const file = formData?.get("file");
  const documentTypeValue = formData?.get("documentType");

  if (!(file instanceof File)) {
    return errorResponse("A PDF file is required.", 400);
  }

  if (file.type !== "application/pdf") {
    return errorResponse("Only PDF uploads are supported in V1.", 400);
  }

  const documentType =
    documentTypeValue === "PURCHASE_INVOICE"
      ? "PURCHASE_INVOICE"
      : "SALES_RECEIVABLE";

  const document = await prisma.financeDocument.create({
    data: {
      workspaceId: access.workspaceId,
      documentType,
      sourceFileName: file.name,
      sourceFileUrl: "pending",
      mimeType: file.type,
      uploadedByUserId: access.userId,
      status: "UPLOADED",
      reviewMode: "INTERNAL",
      currentStep: "upload_received",
    },
  });

  const stored = await saveFinancePdfUpload({
    workspaceId: access.workspaceId,
    documentId: document.id,
    file,
  });

  await prisma.financeDocument.update({
    where: { id: document.id },
    data: {
      sourceFileUrl: stored.relativePath,
    },
  });

  revalidatePath(`/app/workspaces/${workspaceSlug}/finance/documents`);

  return jsonResponse({
    ok: true,
    document: {
      id: document.id,
      sourceFileName: file.name,
      status: "UPLOADED",
      documentType,
    },
  });
}
