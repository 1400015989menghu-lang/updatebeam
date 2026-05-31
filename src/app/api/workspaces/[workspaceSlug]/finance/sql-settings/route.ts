import { revalidatePath } from "next/cache";
import { NextRequest } from "next/server";
import { z } from "zod";

import { errorResponse, jsonResponse } from "@/lib/api-helpers";
import { decryptSecret, encryptSecret, maskCredential } from "@/lib/finance/crypto";
import { verifyFinanceSqlConnection } from "@/lib/finance/master-sync";
import { prisma } from "@/lib/prisma";
import { getWorkspaceAccessContext } from "@/lib/workspaces";

export const runtime = "nodejs";

const payloadSchema = z.object({
  accessKey: z.string().trim().optional().default(""),
  secretKey: z.string().trim().optional().default(""),
  syncEnabled: z.boolean().optional().default(true),
});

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

  const parsed = payloadSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return errorResponse("Invalid SQL settings payload.", 400);
  }

  const existing = await prisma.financeSqlConnection.findUnique({
    where: { workspaceId: access.workspaceId },
  });

  if (!parsed.data.accessKey && !existing) {
    return errorResponse("AccessKey is required for first-time setup.", 400);
  }

  if (!parsed.data.secretKey && !existing) {
    return errorResponse("SecretKey is required for first-time setup.", 400);
  }

  const plainAccessKey = parsed.data.accessKey
    ? parsed.data.accessKey
    : existing
      ? decryptSecret(existing.accessKeyCiphertext)
      : "";
  const plainSecretKey = parsed.data.secretKey
    ? parsed.data.secretKey
    : existing
      ? decryptSecret(existing.secretKeyCiphertext)
      : "";

  try {
    const profile = await verifyFinanceSqlConnection({
      accessKey: plainAccessKey,
      secretKey: plainSecretKey,
    });
    const now = new Date();
    await prisma.$transaction(async (tx) => {
      await tx.financeSqlConnection.upsert({
        where: { workspaceId: access.workspaceId },
        create: {
          workspaceId: access.workspaceId,
          accessKeyCiphertext: encryptSecret(plainAccessKey),
          secretKeyCiphertext: encryptSecret(plainSecretKey),
          syncEnabled: parsed.data.syncEnabled,
          lastVerifiedAt: now,
          lastVerifiedStatus: "SUCCEEDED",
          lastVerificationError: null,
        },
        update: {
          accessKeyCiphertext: encryptSecret(plainAccessKey),
          secretKeyCiphertext: encryptSecret(plainSecretKey),
          syncEnabled: parsed.data.syncEnabled,
          lastVerifiedAt: now,
          lastVerifiedStatus: "SUCCEEDED",
          lastVerificationError: null,
        },
      });

      const row =
        profile && typeof profile === "object"
          ? (profile as Record<string, unknown>)
          : {};
      await tx.financeCompanyProfile.upsert({
        where: { workspaceId: access.workspaceId },
        create: {
          workspaceId: access.workspaceId,
          companyName:
            (typeof row.companyname === "string" && row.companyname) ||
            (typeof row.name === "string" && row.name) ||
            null,
          registrationNo:
            (typeof row.registrationno === "string" && row.registrationno) || null,
          taxNo: (typeof row.taxno === "string" && row.taxno) || null,
          rawPayload: JSON.stringify(profile),
          lastSyncedAt: now,
        },
        update: {
          companyName:
            (typeof row.companyname === "string" && row.companyname) ||
            (typeof row.name === "string" && row.name) ||
            null,
          registrationNo:
            (typeof row.registrationno === "string" && row.registrationno) || null,
          taxNo: (typeof row.taxno === "string" && row.taxno) || null,
          rawPayload: JSON.stringify(profile),
          lastSyncedAt: now,
        },
      });
    });

    revalidatePath(`/app/workspaces/${workspaceSlug}/settings`);
    revalidatePath(`/app/workspaces/${workspaceSlug}/finance`);
    revalidatePath(`/app/workspaces/${workspaceSlug}/finance/contacts`);

    return jsonResponse({
      ok: true,
      accessKeyMasked: maskCredential(plainAccessKey),
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to verify SQL credentials.";

    await prisma.financeSqlConnection.upsert({
      where: { workspaceId: access.workspaceId },
      create: {
        workspaceId: access.workspaceId,
        accessKeyCiphertext: encryptSecret(plainAccessKey),
        secretKeyCiphertext: encryptSecret(plainSecretKey),
        syncEnabled: parsed.data.syncEnabled,
        lastVerifiedStatus: "FAILED",
        lastVerificationError: message,
      },
      update: {
        accessKeyCiphertext: encryptSecret(plainAccessKey),
        secretKeyCiphertext: encryptSecret(plainSecretKey),
        syncEnabled: parsed.data.syncEnabled,
        lastVerifiedStatus: "FAILED",
        lastVerificationError: message,
      },
    });

    return errorResponse(message, 400);
  }
}
