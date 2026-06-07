import { revalidatePath } from "next/cache";
import { NextRequest } from "next/server";
import { z } from "zod";

import { errorResponse, jsonResponse } from "@/lib/api-helpers";
import { getServerAuthSession } from "@/lib/auth";
import { createWorkspaceForUser } from "@/lib/workspaces";

export const runtime = "nodejs";

const createWorkspaceSchema = z.object({
  name: z.string().trim().min(2).max(80),
  makeDefault: z.boolean().optional(),
});

export async function POST(request: NextRequest) {
  const session = await getServerAuthSession();
  const userId = session?.user?.id;

  if (!userId) {
    return errorResponse("Authentication required.", 401);
  }

  const body = await request.json().catch(() => ({}));
  const parsed = createWorkspaceSchema.safeParse(body);

  if (!parsed.success) {
    return errorResponse("Workspace name must be between 2 and 80 characters.", 400);
  }

  try {
    const workspace = await createWorkspaceForUser(userId, {
      name: parsed.data.name,
      type: "TEAM",
      makeDefault: parsed.data.makeDefault ?? true,
    });

    revalidatePath("/app");
    revalidatePath("/app/workspaces");
    revalidatePath(`/app/workspaces/${workspace.workspaceSlug}`);

    return jsonResponse({
      ok: true,
      workspace,
    });
  } catch (error) {
    return errorResponse(
      error instanceof Error ? error.message : "Failed to create workspace.",
      400,
    );
  }
}
