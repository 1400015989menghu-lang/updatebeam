import { redirect } from "next/navigation";

import { getServerAuthSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export type InternalReviewAccessContext = {
  userId: string;
  email: string | null;
  name: string | null;
  role: "ADMIN" | "MEMBER";
  workspaceId: string;
  workspaceSlug: string;
  workspaceName: string;
};

type InternalReviewAccessResult =
  | {
      kind: "authorized";
      context: InternalReviewAccessContext;
    }
  | {
      kind: "unauthenticated";
    }
  | {
      kind: "forbidden";
    };

export async function getInternalReviewAccessResult(): Promise<InternalReviewAccessResult> {
  const session = await getServerAuthSession();
  const userId = session?.user?.id;

  if (!userId) {
    return { kind: "unauthenticated" };
  }

  const [user, membership] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        internalReviewAccess: true,
      },
    }),
    prisma.membership.findFirst({
      where: { userId },
      orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
      include: {
        workspace: true,
      },
    }),
  ]);

  if (!user?.internalReviewAccess || !membership) {
    return { kind: "forbidden" };
  }

  return {
    kind: "authorized",
    context: {
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      workspaceId: membership.workspaceId,
      workspaceSlug: membership.workspace.slug,
      workspaceName: membership.workspace.name,
    },
  };
}

export async function getInternalReviewAccessContext() {
  const result = await getInternalReviewAccessResult();

  return result.kind === "authorized" ? result.context : null;
}

export async function requireInternalReviewAccess(callbackUrl = "/internal/review-queue") {
  const result = await getInternalReviewAccessResult();

  if (result.kind !== "authorized") {
    redirect(`/login?callbackUrl=${encodeURIComponent(callbackUrl)}`);
  }

  return result.context;
}
