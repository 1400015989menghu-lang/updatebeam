import { revalidatePath } from "next/cache";
import { z } from "zod";

import { errorResponse, jsonResponse } from "@/lib/api-helpers";
import { prisma } from "@/lib/prisma";
import { getWorkspaceAccessContext } from "@/lib/workspaces";

export const runtime = "nodejs";

const payloadSchema = z.object({
  normalRequiresAccountantConfirmation: z.boolean(),
  highRiskRequiresConfirmation: z.boolean(),
  highRiskConfirmationMode: z.enum([
    "ACCOUNTANT_ONLY",
    "ACCOUNTANT_OR_CUSTOMER",
  ]),
  highAmountThreshold: z.coerce.number().nonnegative(),
  lowConfidenceThreshold: z.coerce.number().min(0).max(1),
  duplicateCheckEnabled: z.boolean(),
  missingMappingBlocksAutoSync: z.boolean(),
});

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ workspaceSlug: string }> },
) {
  const { workspaceSlug } = await params;
  const access = await getWorkspaceAccessContext(workspaceSlug);

  if (!access) {
    return errorResponse("Authentication required.", 401);
  }

  const policy = await prisma.financeAutomationPolicy.findUnique({
    where: { workspaceId: access.workspaceId },
  });

  return jsonResponse({
    ok: true,
    policy: policy || {
      normalRequiresAccountantConfirmation: false,
      highRiskRequiresConfirmation: true,
      highRiskConfirmationMode: "ACCOUNTANT_OR_CUSTOMER",
      highAmountThreshold: "5000",
      lowConfidenceThreshold: 0.75,
      duplicateCheckEnabled: true,
      missingMappingBlocksAutoSync: true,
    },
  });
}

export async function PATCH(
  request: Request,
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

  const parsed = payloadSchema.safeParse(await request.json().catch(() => ({})));

  if (!parsed.success) {
    return errorResponse("Invalid automation policy payload.", 400);
  }

  const policy = await prisma.financeAutomationPolicy.upsert({
    where: { workspaceId: access.workspaceId },
    create: {
      workspaceId: access.workspaceId,
      ...parsed.data,
      highAmountThreshold: parsed.data.highAmountThreshold,
    },
    update: {
      ...parsed.data,
      highAmountThreshold: parsed.data.highAmountThreshold,
    },
  });

  revalidatePath(`/app/workspaces/${workspaceSlug}/settings`);
  revalidatePath(`/app/workspaces/${workspaceSlug}/finance`);
  revalidatePath(`/app/workspaces/${workspaceSlug}/finance/documents`);

  return jsonResponse({ ok: true, policy });
}
