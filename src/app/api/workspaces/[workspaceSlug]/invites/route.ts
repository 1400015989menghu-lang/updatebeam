import { revalidatePath } from "next/cache";
import { NextRequest } from "next/server";
import { z } from "zod";

import { errorResponse, jsonResponse } from "@/lib/api-helpers";
import { createWorkspaceInvite } from "@/lib/workspace-admin";
import { getWorkspaceAccessContext } from "@/lib/workspaces";

export const runtime = "nodejs";

const createWorkspaceInviteSchema = z.object({
  email: z.string().trim().email(),
  role: z.enum(["ADMIN", "MEMBER"]).default("MEMBER"),
});

function revalidateWorkspaceInvitePaths(workspaceSlug: string) {
  revalidatePath("/app");
  revalidatePath("/app/workspaces");
  revalidatePath(`/app/workspaces/${workspaceSlug}`);
  revalidatePath(`/app/workspaces/${workspaceSlug}/members`);
  revalidatePath(`/app/workspaces/${workspaceSlug}/settings`);
  revalidatePath(`/app/operators`);
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ workspaceSlug: string }> },
) {
  const { workspaceSlug } = await params;
  const access = await getWorkspaceAccessContext(workspaceSlug);

  if (!access) {
    return errorResponse("Authentication required.", 401);
  }

  const body = await request.json().catch(() => ({}));
  const parsed = createWorkspaceInviteSchema.safeParse(body);

  if (!parsed.success) {
    return errorResponse("Enter a valid invite email and role.", 400);
  }

  try {
    const invite = await createWorkspaceInvite(access, parsed.data);
    revalidateWorkspaceInvitePaths(workspaceSlug);

    return jsonResponse({
      ok: true,
      invite,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to create workspace invite.";
    const status =
      message === "Only workspace owners can manage members." ? 403 : 400;

    return errorResponse(message, status);
  }
}
