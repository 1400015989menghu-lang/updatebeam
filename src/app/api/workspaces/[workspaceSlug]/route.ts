import { revalidatePath } from "next/cache";
import { NextRequest } from "next/server";

import { errorResponse, jsonResponse } from "@/lib/api-helpers";
import { prisma } from "@/lib/prisma";
import { getWorkspaceAccessContext } from "@/lib/workspaces";

export const runtime = "nodejs";

export async function PATCH(
  request: NextRequest,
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

  const body = await request.json().catch(() => ({}));
  const nextName = typeof body.name === "string" ? body.name.trim() : "";

  if (nextName.length < 2 || nextName.length > 80) {
    return errorResponse("Workspace name must be between 2 and 80 characters.", 400);
  }

  const workspace = await prisma.workspace.update({
    where: { slug: workspaceSlug },
    data: {
      name: nextName,
    },
    select: {
      slug: true,
      name: true,
      updatedAt: true,
    },
  });

  revalidatePath(`/app/workspaces/${workspaceSlug}`);
  revalidatePath(`/app/workspaces/${workspaceSlug}/settings`);
  revalidatePath("/app/workspaces");

  return jsonResponse({
    ok: true,
    workspace: {
      slug: workspace.slug,
      name: workspace.name,
      updatedAt: workspace.updatedAt.toISOString(),
    },
  });
}
