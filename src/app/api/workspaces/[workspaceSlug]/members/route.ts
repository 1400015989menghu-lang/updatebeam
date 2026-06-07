import { revalidatePath } from "next/cache";
import { NextRequest } from "next/server";
import { z } from "zod";

import { errorResponse, jsonResponse } from "@/lib/api-helpers";
import { getWorkspaceAccessContext } from "@/lib/workspaces";
import { addWorkspaceMember } from "@/lib/workspace-admin";

export const runtime = "nodejs";

const createWorkspaceMemberSchema = z.object({
  email: z.string().trim().email(),
  role: z.enum(["ADMIN", "MEMBER"]).default("MEMBER"),
});

function revalidateWorkspaceMembershipPaths(workspaceSlug: string) {
  revalidatePath("/app");
  revalidatePath("/app/workspaces");
  revalidatePath(`/app/workspaces/${workspaceSlug}`);
  revalidatePath(`/app/workspaces/${workspaceSlug}/members`);
  revalidatePath(`/app/workspaces/${workspaceSlug}/settings`);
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
  const parsed = createWorkspaceMemberSchema.safeParse(body);

  if (!parsed.success) {
    return errorResponse("Enter a valid operator email and role.", 400);
  }

  try {
    const member = await addWorkspaceMember(access, parsed.data);
    revalidateWorkspaceMembershipPaths(workspaceSlug);

    return jsonResponse({
      ok: true,
      member,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to add workspace member.";
    const status =
      message === "Only workspace owners can manage members." ? 403 : 400;

    return errorResponse(message, status);
  }
}
