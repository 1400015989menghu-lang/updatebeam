import { revalidatePath } from "next/cache";

import { errorResponse, jsonResponse } from "@/lib/api-helpers";
import { sendCustomerConfirmationEmail } from "@/lib/finance/customer-confirmation";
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
    const task = await sendCustomerConfirmationEmail({
      workspaceId: access.workspaceId,
      documentId,
    });

    revalidatePath(`/app/workspaces/${workspaceSlug}/finance/documents`);
    revalidatePath(`/app/workspaces/${workspaceSlug}/finance/documents/${documentId}`);
    revalidatePath(`/app/workspaces/${workspaceSlug}/finance/reviews`);
    revalidatePath(`/app/workspaces/${workspaceSlug}/finance/ai`);

    return jsonResponse({
      ok: true,
      task: {
        customerEmail: task.customerEmail,
        confirmationUrl: task.confirmationUrl,
      },
    });
  } catch (error) {
    revalidatePath(`/app/workspaces/${workspaceSlug}/finance/documents/${documentId}`);
    revalidatePath(`/app/workspaces/${workspaceSlug}/finance/reviews`);
    revalidatePath(`/app/workspaces/${workspaceSlug}/finance/ai`);

    return jsonResponse(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to send customer confirmation email.",
        refreshDocument: true,
      },
      400,
    );
  }
}
