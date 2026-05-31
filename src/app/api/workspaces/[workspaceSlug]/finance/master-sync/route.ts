import { revalidatePath } from "next/cache";

import { errorResponse, jsonResponse } from "@/lib/api-helpers";
import { runWorkspaceMasterSync } from "@/lib/finance/master-sync";
import { getWorkspaceAccessContext } from "@/lib/workspaces";

export const runtime = "nodejs";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ workspaceSlug: string }> },
) {
  const { workspaceSlug } = await params;
  const access = await getWorkspaceAccessContext(workspaceSlug);

  if (!access) {
    return errorResponse("Authentication required.", 401);
  }

  if (access.workspaceRole !== "OWNER" && access.workspaceRole !== "ADMIN") {
    return errorResponse("Forbidden.", 403);
  }

  try {
    const run = await runWorkspaceMasterSync({
      workspaceId: access.workspaceId,
      requestedByUserId: access.userId,
      triggerType: "MANUAL",
    });

    revalidatePath(`/app/workspaces/${workspaceSlug}/settings`);
    revalidatePath(`/app/workspaces/${workspaceSlug}/finance`);
    revalidatePath(`/app/workspaces/${workspaceSlug}/finance/contacts`);
    revalidatePath(`/app/workspaces/${workspaceSlug}/finance/sync-jobs`);

    return jsonResponse({
      ok: true,
      run: {
        id: run.id,
        status: run.status,
        customerCount: run.customerCount,
        supplierCount: run.supplierCount,
        stockItemCount: run.stockItemCount,
        taxCount: run.taxCount,
        termsCount: run.termsCount,
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to sync SQL master data.";
    return errorResponse(message, 400);
  }
}
