import { revalidatePath } from "next/cache";
import { NextRequest } from "next/server";

import { errorResponse, jsonResponse } from "@/lib/api-helpers";
import { revokeWorkspaceInvite } from "@/lib/workspace-admin";
import { getWorkspaceAccessContext } from "@/lib/workspaces";

export const runtime = "nodejs";

function revalidateWorkspaceInvitePaths(workspaceSlug: string) {
  revalidatePath("/app");
  revalidatePath("/app/workspaces");
  revalidatePath(`/app/workspaces/${workspaceSlug}`);
  revalidatePath(`/app/workspaces/${workspaceSlug}/members`);
  revalidatePath(`/app/workspaces/${workspaceSlug}/settings`);
  revalidatePath(`/app/operators`);
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ workspaceSlug: string; inviteId: string }> },
) {
  const { workspaceSlug, inviteId } = await params;
  const access = await getWorkspaceAccessContext(workspaceSlug);

  if (!access) {
    return errorResponse("Authentication required.", 401);
  }

  try {
    const invite = await revokeWorkspaceInvite(access, inviteId);
    revalidateWorkspaceInvitePaths(workspaceSlug);

    return jsonResponse({
      ok: true,
      invite,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to revoke workspace invite.";
    const status =
      message === "Only workspace owners can manage members." ? 403 : 400;

    return errorResponse(message, status);
  }
}
