import { revalidatePath } from "next/cache";
import { NextRequest } from "next/server";
import { z } from "zod";

import { errorResponse, jsonResponse } from "@/lib/api-helpers";
import { getServerAuthSession } from "@/lib/auth";
import { setDefaultWorkspaceMembership } from "@/lib/workspaces";

export const runtime = "nodejs";

const setDefaultWorkspaceSchema = z.object({
  workspaceSlug: z.string().trim().min(2).max(120),
});

export async function PATCH(request: NextRequest) {
  const session = await getServerAuthSession();
  const userId = session?.user?.id;

  if (!userId) {
    return errorResponse("Authentication required.", 401);
  }

  const body = await request.json().catch(() => ({}));
  const parsed = setDefaultWorkspaceSchema.safeParse(body);

  if (!parsed.success) {
    return errorResponse("Workspace slug is required.", 400);
  }

  try {
    const workspace = await setDefaultWorkspaceMembership(userId, parsed.data.workspaceSlug);

    revalidatePath("/app");
    revalidatePath("/app/workspaces");
    revalidatePath(`/app/workspaces/${workspace.workspaceSlug}`);

    return jsonResponse({
      ok: true,
      workspace,
    });
  } catch (error) {
    return errorResponse(
      error instanceof Error ? error.message : "Failed to update default workspace.",
      400,
    );
  }
}
