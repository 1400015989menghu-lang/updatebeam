import { revalidatePath } from "next/cache";
import { NextRequest } from "next/server";
import { z } from "zod";

import { errorResponse, jsonResponse } from "@/lib/api-helpers";
import { updateWorkspaceMemberRole, removeWorkspaceMember } from "@/lib/workspace-admin";
import { getWorkspaceAccessContext } from "@/lib/workspaces";

export const runtime = "nodejs";

const updateWorkspaceMemberRoleSchema = z.object({
  role: z.enum(["ADMIN", "MEMBER"]),
});

function revalidateWorkspaceMembershipPaths(workspaceSlug: string) {
  revalidatePath("/app");
  revalidatePath("/app/workspaces");
  revalidatePath(`/app/workspaces/${workspaceSlug}`);
  revalidatePath(`/app/workspaces/${workspaceSlug}/members`);
  revalidatePath(`/app/workspaces/${workspaceSlug}/settings`);
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ workspaceSlug: string; membershipId: string }> },
) {
  const { workspaceSlug, membershipId } = await params;
  const access = await getWorkspaceAccessContext(workspaceSlug);

  if (!access) {
    return errorResponse("Authentication required.", 401);
  }

  const body = await request.json().catch(() => ({}));
  const parsed = updateWorkspaceMemberRoleSchema.safeParse(body);

  if (!parsed.success) {
    return errorResponse("Workspace role must be ADMIN or MEMBER.", 400);
  }

  try {
    const member = await updateWorkspaceMemberRole(access, membershipId, parsed.data.role);
    revalidateWorkspaceMembershipPaths(workspaceSlug);

    return jsonResponse({
      ok: true,
      member,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to update workspace member.";
    const status =
      message === "Only workspace owners can manage members." ? 403 : 400;

    return errorResponse(message, status);
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ workspaceSlug: string; membershipId: string }> },
) {
  const { workspaceSlug, membershipId } = await params;
  const access = await getWorkspaceAccessContext(workspaceSlug);

  if (!access) {
    return errorResponse("Authentication required.", 401);
  }

  try {
    const result = await removeWorkspaceMember(access, membershipId);
    revalidateWorkspaceMembershipPaths(workspaceSlug);

    return jsonResponse({
      ok: true,
      result,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to remove workspace member.";
    const status =
      message === "Only workspace owners can manage members." ? 403 : 400;

    return errorResponse(message, status);
  }
}
