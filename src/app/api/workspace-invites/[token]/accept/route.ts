import { revalidatePath } from "next/cache";
import { NextRequest } from "next/server";

import { errorResponse, jsonResponse } from "@/lib/api-helpers";
import { getServerAuthSession } from "@/lib/auth";
import { acceptWorkspaceInvite } from "@/lib/workspace-admin";

export const runtime = "nodejs";

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ token: string }> },
) {
  const session = await getServerAuthSession();
  const userId = session?.user?.id;

  if (!userId) {
    return errorResponse("Authentication required.", 401);
  }

  const { token } = await params;

  try {
    const result = await acceptWorkspaceInvite(userId, token);
    revalidatePath("/app");
    revalidatePath("/app/workspaces");
    revalidatePath("/app/operators");
    revalidatePath(`/app/workspaces/${result.membership.workspaceSlug}`);
    revalidatePath(`/app/workspaces/${result.membership.workspaceSlug}/members`);
    revalidatePath(`/join/${token}`);

    return jsonResponse({
      ok: true,
      result,
    });
  } catch (error) {
    return errorResponse(
      error instanceof Error ? error.message : "Failed to accept workspace invite.",
      400,
    );
  }
}
