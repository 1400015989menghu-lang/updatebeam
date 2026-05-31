import type { Prisma, WorkspaceType } from "@prisma/client";
import { redirect } from "next/navigation";

import { prisma } from "@/lib/prisma";

function fallbackWorkspaceName(email: string | null | undefined) {
  const localPart = (email || "").split("@")[0]?.trim();

  if (localPart) {
    return `${localPart}'s workspace`;
  }

  return "Personal workspace";
}

function buildWorkspaceSlug(userId: string) {
  return `workspace-${userId.slice(-8)}`;
}

function slugifyWorkspaceName(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

async function buildUniqueWorkspaceSlug(
  tx: Prisma.TransactionClient,
  name: string,
  userId: string,
) {
  const baseSlug = slugifyWorkspaceName(name) || buildWorkspaceSlug(userId);

  for (let suffix = 0; suffix < 100; suffix += 1) {
    const candidate = suffix === 0 ? baseSlug : `${baseSlug}-${suffix + 1}`;
    const existingWorkspace = await tx.workspace.findUnique({
      where: { slug: candidate },
      select: { id: true },
    });

    if (!existingWorkspace) {
      return candidate;
    }
  }

  return `${baseSlug}-${Date.now().toString().slice(-6)}`;
}

export async function getDefaultWorkspaceMembership(userId: string) {
  return prisma.membership.findFirst({
    where: { userId },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    include: {
      workspace: true,
    },
  });
}

export type WorkspaceMembershipSummary = {
  membershipId: string;
  workspaceId: string;
  workspaceSlug: string;
  workspaceName: string;
  workspaceType: "PERSONAL" | "TEAM";
  workspaceRole: "OWNER" | "ADMIN" | "MEMBER";
  isDefault: boolean;
  memberCount: number;
  pendingInviteCount: number;
  joinedAt: string;
};

function toIsoDateString(value: Date) {
  return value.toISOString();
}

export async function listUserWorkspaceMemberships(userId: string) {
  const memberships = await prisma.membership.findMany({
    where: { userId },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    select: {
      id: true,
      role: true,
      isDefault: true,
      createdAt: true,
      workspaceId: true,
      workspace: {
        select: {
          id: true,
          slug: true,
          name: true,
          type: true,
          invites: {
            where: {
              status: "PENDING",
              expiresAt: {
                gt: new Date(),
              },
            },
            select: {
              id: true,
            },
          },
          _count: {
            select: {
              memberships: true,
            },
          },
        },
      },
    },
  });

  return memberships.map((membership) => ({
    membershipId: membership.id,
    workspaceId: membership.workspaceId,
    workspaceSlug: membership.workspace.slug,
    workspaceName: membership.workspace.name,
    workspaceType: membership.workspace.type,
    workspaceRole: membership.role,
    isDefault: membership.isDefault,
    memberCount: membership.workspace._count.memberships,
    pendingInviteCount: membership.workspace.invites.length,
    joinedAt: toIsoDateString(membership.createdAt),
  })) satisfies WorkspaceMembershipSummary[];
}

export type WorkspaceAccessContext = {
  userId: string;
  email: string | null;
  name: string | null;
  role: "ADMIN" | "MEMBER";
  workspaceId: string;
  workspaceSlug: string;
  workspaceName: string;
  workspaceRole: "OWNER" | "ADMIN" | "MEMBER";
  isDefaultWorkspace: boolean;
};

export async function ensureUserWorkspaceMembership(userId: string) {
  const existingMembership = await getDefaultWorkspaceMembership(userId);

  if (existingMembership) {
    if (existingMembership.isDefault) {
      return existingMembership;
    }

    return prisma.membership.update({
      where: { id: existingMembership.id },
      data: { isDefault: true },
      include: {
        workspace: true,
      },
    });
  }

  return prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
      },
    });

    if (!user) {
      throw new Error("User not found while provisioning workspace.");
    }

    const workspace = await tx.workspace.create({
      data: {
        slug: buildWorkspaceSlug(user.id),
        name: fallbackWorkspaceName(user.email),
        type: "PERSONAL",
        createdByUserId: user.id,
      },
    });

    return tx.membership.create({
      data: {
        userId: user.id,
        workspaceId: workspace.id,
        role: "OWNER",
        isDefault: true,
      },
      include: {
        workspace: true,
      },
    });
  });
}

export async function createWorkspaceForUser(
  userId: string,
  input: {
    name: string;
    type?: WorkspaceType;
    makeDefault?: boolean;
  },
) {
  const workspaceName = input.name.trim();

  if (!workspaceName) {
    throw new Error("Workspace name is required.");
  }

  return prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
      },
    });

    if (!user) {
      throw new Error("User not found while creating workspace.");
    }

    const existingMembership = await tx.membership.findFirst({
      where: { userId },
      select: { id: true },
    });
    const makeDefault = input.makeDefault ?? !existingMembership;

    if (makeDefault) {
      await tx.membership.updateMany({
        where: { userId },
        data: { isDefault: false },
      });
    }

    const workspace = await tx.workspace.create({
      data: {
        slug: await buildUniqueWorkspaceSlug(tx, workspaceName, user.id),
        name: workspaceName,
        type: input.type ?? "TEAM",
        createdByUserId: user.id,
      },
    });

    const membership = await tx.membership.create({
      data: {
        userId: user.id,
        workspaceId: workspace.id,
        role: "OWNER",
        isDefault: makeDefault,
      },
      include: {
        workspace: {
          include: {
            _count: {
              select: {
                memberships: true,
              },
            },
          },
        },
      },
    });

    return {
      membershipId: membership.id,
      workspaceId: membership.workspaceId,
      workspaceSlug: membership.workspace.slug,
      workspaceName: membership.workspace.name,
      workspaceType: membership.workspace.type,
      workspaceRole: membership.role,
      isDefault: membership.isDefault,
      memberCount: membership.workspace._count.memberships,
      pendingInviteCount: 0,
      joinedAt: toIsoDateString(membership.createdAt),
    } satisfies WorkspaceMembershipSummary;
  });
}

export async function setDefaultWorkspaceMembership(userId: string, workspaceSlug: string) {
  return prisma.$transaction(async (tx) => {
    const membership = await tx.membership.findFirst({
      where: {
        userId,
        workspace: {
          slug: workspaceSlug,
        },
      },
      include: {
        workspace: {
          include: {
            _count: {
              select: {
                memberships: true,
              },
            },
          },
        },
      },
    });

    if (!membership) {
      throw new Error("Workspace membership not found.");
    }

    if (!membership.isDefault) {
      await tx.membership.updateMany({
        where: { userId },
        data: { isDefault: false },
      });

      await tx.membership.update({
        where: { id: membership.id },
        data: { isDefault: true },
      });
    }

    return {
      membershipId: membership.id,
      workspaceId: membership.workspaceId,
      workspaceSlug: membership.workspace.slug,
      workspaceName: membership.workspace.name,
      workspaceType: membership.workspace.type,
      workspaceRole: membership.role,
      isDefault: true,
      memberCount: membership.workspace._count.memberships,
      pendingInviteCount: 0,
      joinedAt: toIsoDateString(membership.createdAt),
    } satisfies WorkspaceMembershipSummary;
  });
}

export async function getWorkspaceAccessContext(workspaceSlug?: string | null) {
  const { getServerAuthSession } = await import("@/lib/auth");
  const session = await getServerAuthSession();
  const userId = session?.user?.id;

  if (!userId) {
    return null;
  }

  const membership = await prisma.membership.findFirst({
    where: {
      userId,
      ...(workspaceSlug ? { workspace: { slug: workspaceSlug } } : {}),
    },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    include: {
      user: {
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
        },
      },
      workspace: true,
    },
  });

  if (!membership) {
    return null;
  }

  return {
    userId: membership.user.id,
    email: membership.user.email,
    name: membership.user.name,
    role: membership.user.role,
    workspaceId: membership.workspaceId,
    workspaceSlug: membership.workspace.slug,
    workspaceName: membership.workspace.name,
    workspaceRole: membership.role,
    isDefaultWorkspace: membership.isDefault,
  } satisfies WorkspaceAccessContext;
}

export async function requireWorkspaceAccess(options?: {
  workspaceSlug?: string | null;
  callbackUrl?: string;
}) {
  const callbackUrl =
    options?.callbackUrl ||
    (options?.workspaceSlug
      ? `/app/workspaces/${encodeURIComponent(options.workspaceSlug)}`
      : "/app");
  const context = await getWorkspaceAccessContext(options?.workspaceSlug);

  if (!context) {
    redirect(`/login?callbackUrl=${encodeURIComponent(callbackUrl)}`);
  }

  return context;
}
