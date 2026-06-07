import { randomBytes } from "node:crypto";

import type { MembershipRole, Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { decryptSecret, maskCredential } from "@/lib/finance/crypto";
import {
  detectFinanceSqlModeFromAccessKey,
  type FinanceSqlMode,
} from "@/lib/finance/sql-mode";
import type { WorkspaceAccessContext } from "@/lib/workspaces";

function isoDateTimeString(value: Date | string | null | undefined) {
  if (!value) {
    return null;
  }

  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}

function canManageWorkspaceMembers(access: WorkspaceAccessContext) {
  return access.workspaceRole === "OWNER";
}

async function ensureUserDefaultWorkspaceMembership(
  tx: Prisma.TransactionClient,
  userId: string,
) {
  const memberships = await tx.membership.findMany({
    where: { userId },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    select: {
      id: true,
      isDefault: true,
    },
  });

  if (memberships.length === 0) {
    return null;
  }

  const defaultMembership = memberships.find((membership) => membership.isDefault) ?? memberships[0];

  await tx.membership.updateMany({
    where: { userId },
    data: {
      isDefault: false,
    },
  });

  await tx.membership.update({
    where: {
      id: defaultMembership.id,
    },
    data: {
      isDefault: true,
    },
  });

  return defaultMembership.id;
}

async function getWorkspaceMembershipForMutation(
  tx: Prisma.TransactionClient,
  workspaceSlug: string,
  membershipId: string,
) {
  return tx.membership.findFirst({
    where: {
      id: membershipId,
      workspace: {
        slug: workspaceSlug,
      },
    },
    include: {
      user: {
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
        },
      },
      workspace: {
        select: {
          id: true,
          slug: true,
          name: true,
        },
      },
    },
  });
}

export type WorkspaceMemberSummary = {
  membershipId: string;
  userId: string;
  email: string | null;
  name: string | null;
  role: "OWNER" | "ADMIN" | "MEMBER";
  userRole: "ADMIN" | "MEMBER";
  isDefault: boolean;
  isCurrentUser: boolean;
  canChangeRole: boolean;
  canRemove: boolean;
  createdAt: string;
};

export type WorkspaceMembersData = {
  workspace: {
    id: string;
    slug: string;
    name: string;
    memberCount: number;
    currentUserWorkspaceRole: "OWNER" | "ADMIN" | "MEMBER";
    canManageMembers: boolean;
  };
  members: WorkspaceMemberSummary[];
  invites: WorkspaceInviteSummary[];
  knownOperators: OperatorDirectoryEntry[];
};

export type OperatorDirectoryEntry = {
  userId: string;
  email: string | null;
  name: string | null;
  userRole: "ADMIN" | "MEMBER";
  internalReviewAccess: boolean;
  joinedAt: string;
  currentWorkspaceMember: boolean;
  canAddToCurrentWorkspace: boolean;
  workspaceCount: number;
  workspaces: Array<{
    membershipId: string;
    workspaceSlug: string;
    workspaceName: string;
    role: "OWNER" | "ADMIN" | "MEMBER";
    isDefault: boolean;
  }>;
};

export type OperatorDirectoryData = {
  operatorCount: number;
  adminCount: number;
  membersWithWorkspaceCount: number;
  filterQuery: string;
  currentWorkspace: {
    workspaceSlug: string;
    workspaceName: string;
    viewerRole: "OWNER" | "ADMIN" | "MEMBER";
    canManageMembers: boolean;
  } | null;
  operators: OperatorDirectoryEntry[];
};

export type OperatorDetailData = {
  operator: OperatorDirectoryEntry;
  currentWorkspace: {
    workspaceSlug: string;
    workspaceName: string;
    viewerRole: "OWNER" | "ADMIN" | "MEMBER";
    canManageMembers: boolean;
    currentWorkspaceMember: boolean;
    currentWorkspaceMembershipId: string | null;
    currentWorkspaceMembershipRole: "OWNER" | "ADMIN" | "MEMBER" | null;
    canAddToCurrentWorkspace: boolean;
    canChangeCurrentWorkspaceRole: boolean;
    canRemoveFromCurrentWorkspace: boolean;
  };
};

export type WorkspaceInviteSummary = {
  inviteId: string;
  token: string;
  email: string;
  role: MembershipRole;
  status: "PENDING" | "ACCEPTED" | "REVOKED" | "EXPIRED";
  expiresAt: string;
  acceptedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  invitedBy: {
    userId: string;
    email: string | null;
    name: string | null;
  };
  acceptedBy: {
    userId: string;
    email: string | null;
    name: string | null;
  } | null;
  acceptPath: string;
  isActive: boolean;
  canRevoke: boolean;
  canRefresh: boolean;
};

export type WorkspaceInvitePreview = {
  inviteId: string;
  token: string;
  email: string;
  role: MembershipRole;
  status: "PENDING" | "ACCEPTED" | "REVOKED" | "EXPIRED";
  expiresAt: string;
  acceptedAt: string | null;
  workspace: {
    id: string;
    slug: string;
    name: string;
  };
  invitedBy: {
    userId: string;
    email: string | null;
    name: string | null;
  };
};

async function listInternalOperators(options?: {
  currentWorkspaceUserIds?: Set<string>;
  canManageMembers?: boolean;
  query?: string;
}) {
  const filterQuery = options?.query?.trim().toLowerCase() || "";
  const users = await prisma.user.findMany({
    where: {
      internalReviewAccess: true,
      ...(filterQuery
        ? {
            OR: [
              { email: { contains: filterQuery } },
              { name: { contains: filterQuery } },
            ],
          }
        : {}),
    },
    orderBy: [{ name: "asc" }, { email: "asc" }],
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      internalReviewAccess: true,
      createdAt: true,
      memberships: {
        orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
        select: {
          id: true,
          role: true,
          isDefault: true,
          workspace: {
            select: {
              slug: true,
              name: true,
            },
          },
        },
      },
    },
  });

  return users.map((user) => {
    const currentWorkspaceMember = options?.currentWorkspaceUserIds
      ? options.currentWorkspaceUserIds.has(user.id)
      : false;

    return {
      userId: user.id,
      email: user.email,
      name: user.name,
      userRole: user.role,
      internalReviewAccess: user.internalReviewAccess,
      joinedAt: isoDateTimeString(user.createdAt) || "",
      currentWorkspaceMember,
      canAddToCurrentWorkspace:
        Boolean(options?.canManageMembers) && !currentWorkspaceMember,
      workspaceCount: user.memberships.length,
      workspaces: user.memberships.map((membership) => ({
        membershipId: membership.id,
        workspaceSlug: membership.workspace.slug,
        workspaceName: membership.workspace.name,
        role: membership.role,
        isDefault: membership.isDefault,
      })),
    } satisfies OperatorDirectoryEntry;
  });
}

function isInviteExpired(expiresAt: Date | string) {
  return new Date(expiresAt).getTime() <= Date.now();
}

function buildInviteToken() {
  return randomBytes(18).toString("base64url");
}

function toWorkspaceInviteSummary(
  invite: {
    id: string;
    token: string;
    email: string;
    role: MembershipRole;
    status: "PENDING" | "ACCEPTED" | "REVOKED" | "EXPIRED";
    expiresAt: Date;
    acceptedAt: Date | null;
    revokedAt: Date | null;
    createdAt: Date;
    invitedByUser: {
      id: string;
      email: string | null;
      name: string | null;
    };
    acceptedByUser: {
      id: string;
      email: string | null;
      name: string | null;
    } | null;
  },
  canRevoke: boolean,
) {
  const expired = isInviteExpired(invite.expiresAt);
  const derivedStatus =
    invite.status === "PENDING" && expired ? "EXPIRED" : invite.status;

  return {
    inviteId: invite.id,
    token: invite.token,
    email: invite.email,
    role: invite.role,
    status: derivedStatus,
    expiresAt: isoDateTimeString(invite.expiresAt) || "",
    acceptedAt: isoDateTimeString(invite.acceptedAt),
    revokedAt: isoDateTimeString(invite.revokedAt),
    createdAt: isoDateTimeString(invite.createdAt) || "",
    invitedBy: {
      userId: invite.invitedByUser.id,
      email: invite.invitedByUser.email,
      name: invite.invitedByUser.name,
    },
    acceptedBy: invite.acceptedByUser
      ? {
          userId: invite.acceptedByUser.id,
          email: invite.acceptedByUser.email,
          name: invite.acceptedByUser.name,
        }
      : null,
    acceptPath: `/join/${invite.token}`,
    isActive: derivedStatus === "PENDING",
    canRevoke: canRevoke && derivedStatus === "PENDING",
    canRefresh: canRevoke && derivedStatus !== "ACCEPTED",
  } satisfies WorkspaceInviteSummary;
}

export async function getOperatorDirectoryData(
  query?: string,
  access?: WorkspaceAccessContext,
) {
  let currentWorkspaceUserIds: Set<string> | undefined;
  let canManageMembers = false;

  if (access) {
    canManageMembers = canManageWorkspaceMembers(access);
    const memberships = await prisma.membership.findMany({
      where: {
        workspaceId: access.workspaceId,
      },
      select: {
        userId: true,
      },
    });
    currentWorkspaceUserIds = new Set(memberships.map((membership) => membership.userId));
  }

  const operators = await listInternalOperators({
    query,
    currentWorkspaceUserIds,
    canManageMembers,
  });

  return {
    operatorCount: operators.length,
    adminCount: operators.filter((operator) => operator.userRole === "ADMIN").length,
    membersWithWorkspaceCount: operators.filter((operator) => operator.workspaceCount > 0).length,
    filterQuery: query?.trim() || "",
    currentWorkspace: access
      ? {
          workspaceSlug: access.workspaceSlug,
          workspaceName: access.workspaceName,
          viewerRole: access.workspaceRole,
          canManageMembers,
        }
      : null,
    operators,
  } satisfies OperatorDirectoryData;
}

export async function getOperatorDetailData(
  userId: string,
  access: WorkspaceAccessContext,
) {
  const operator = (await listInternalOperators()).find((entry) => entry.userId === userId);

  if (!operator) {
    return null;
  }

  const currentWorkspaceMembership =
    operator.workspaces.find((workspace) => workspace.workspaceSlug === access.workspaceSlug) || null;
  const canManageMembers = canManageWorkspaceMembers(access);

  return {
    operator,
    currentWorkspace: {
      workspaceSlug: access.workspaceSlug,
      workspaceName: access.workspaceName,
      viewerRole: access.workspaceRole,
      canManageMembers,
      currentWorkspaceMember: Boolean(currentWorkspaceMembership),
      currentWorkspaceMembershipId: currentWorkspaceMembership?.membershipId ?? null,
      currentWorkspaceMembershipRole: currentWorkspaceMembership?.role ?? null,
      canAddToCurrentWorkspace: canManageMembers && !currentWorkspaceMembership,
      canChangeCurrentWorkspaceRole:
        canManageMembers &&
        Boolean(currentWorkspaceMembership) &&
        currentWorkspaceMembership?.role !== "OWNER",
      canRemoveFromCurrentWorkspace:
        canManageMembers &&
        Boolean(currentWorkspaceMembership) &&
        currentWorkspaceMembership?.role !== "OWNER" &&
        operator.userId !== access.userId,
    },
  } satisfies OperatorDetailData;
}

export async function getWorkspaceSettingsData(workspaceSlug: string) {
  const workspace = await prisma.workspace.findUnique({
    where: { slug: workspaceSlug },
    include: {
      createdByUser: {
        select: {
          email: true,
          name: true,
        },
      },
      _count: {
        select: {
          memberships: true,
        },
      },
      financeAutomationPolicy: true,
      financeSqlConnection: true,
      financeCompanyProfile: true,
    },
  });

  if (!workspace) {
    return null;
  }

  let sqlMode: FinanceSqlMode = "unconfigured";
  let accessKeyPreview = "";

  if (workspace.financeSqlConnection?.accessKeyCiphertext) {
    try {
      const accessKey = decryptSecret(
        workspace.financeSqlConnection.accessKeyCiphertext,
      );
      sqlMode = detectFinanceSqlModeFromAccessKey(accessKey);
      accessKeyPreview = maskCredential(accessKey);
    } catch {
      sqlMode = "unconfigured";
      accessKeyPreview = "";
    }
  }

  return {
    id: workspace.id,
    slug: workspace.slug,
    name: workspace.name,
    type: workspace.type,
    memberCount: workspace._count.memberships,
    createdAt: isoDateTimeString(workspace.createdAt) || "",
    updatedAt: isoDateTimeString(workspace.updatedAt) || "",
    createdBy: workspace.createdByUser?.email || workspace.createdByUser?.name || "Unknown",
    financeSettings: workspace.financeSqlConnection
      ? {
          syncEnabled: workspace.financeSqlConnection.syncEnabled,
          syncIntervalMinutes: workspace.financeSqlConnection.syncIntervalMinutes,
          hasCredentials: Boolean(
            workspace.financeSqlConnection.accessKeyCiphertext &&
              workspace.financeSqlConnection.secretKeyCiphertext,
          ),
          lastVerifiedAt:
            isoDateTimeString(workspace.financeSqlConnection.lastVerifiedAt) || "",
          lastVerifiedStatus: workspace.financeSqlConnection.lastVerifiedStatus || "",
          lastVerificationError:
            workspace.financeSqlConnection.lastVerificationError || "",
          lastSyncStartedAt:
            isoDateTimeString(workspace.financeSqlConnection.lastSyncStartedAt) || "",
          lastSyncFinishedAt:
            isoDateTimeString(workspace.financeSqlConnection.lastSyncFinishedAt) || "",
          lastSyncStatus: workspace.financeSqlConnection.lastSyncStatus || "",
          lastSyncError: workspace.financeSqlConnection.lastSyncError || "",
          companyName: workspace.financeCompanyProfile?.companyName || "",
          companyTaxNo: workspace.financeCompanyProfile?.taxNo || "",
          sqlMode,
          accessKeyPreview,
        }
      : {
          syncEnabled: true,
          syncIntervalMinutes: 60,
          hasCredentials: false,
          lastVerifiedAt: "",
          lastVerifiedStatus: "",
          lastVerificationError: "",
          lastSyncStartedAt: "",
          lastSyncFinishedAt: "",
          lastSyncStatus: "",
          lastSyncError: "",
          companyName: workspace.financeCompanyProfile?.companyName || "",
          companyTaxNo: workspace.financeCompanyProfile?.taxNo || "",
          sqlMode: "unconfigured" as FinanceSqlMode,
          accessKeyPreview: "",
        },
    financeAutomationPolicy: workspace.financeAutomationPolicy
      ? {
          normalRequiresAccountantConfirmation:
            workspace.financeAutomationPolicy.normalRequiresAccountantConfirmation,
          highRiskRequiresConfirmation:
            workspace.financeAutomationPolicy.highRiskRequiresConfirmation,
          highRiskConfirmationMode:
            workspace.financeAutomationPolicy.highRiskConfirmationMode,
          highAmountThreshold: String(
            workspace.financeAutomationPolicy.highAmountThreshold,
          ),
          lowConfidenceThreshold:
            workspace.financeAutomationPolicy.lowConfidenceThreshold,
          duplicateCheckEnabled:
            workspace.financeAutomationPolicy.duplicateCheckEnabled,
          missingMappingBlocksAutoSync:
            workspace.financeAutomationPolicy.missingMappingBlocksAutoSync,
        }
      : {
          normalRequiresAccountantConfirmation: false,
          highRiskRequiresConfirmation: true,
          highRiskConfirmationMode: "ACCOUNTANT_OR_CUSTOMER",
          highAmountThreshold: "5000",
          lowConfidenceThreshold: 0.75,
          duplicateCheckEnabled: true,
          missingMappingBlocksAutoSync: true,
        },
  };
}

export async function getWorkspaceMembersData(
  workspaceSlug: string,
  access: WorkspaceAccessContext,
): Promise<WorkspaceMembersData | null> {
  const workspace = await prisma.workspace.findUnique({
    where: { slug: workspaceSlug },
    select: {
      id: true,
      slug: true,
      name: true,
      memberships: {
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
        },
      },
    },
  });

  if (!workspace) {
    return null;
  }

  const canManageMembers = canManageWorkspaceMembers(access);
  const workspaceMemberIds = new Set(workspace.memberships.map((membership) => membership.user.id));
  const knownOperators = await listInternalOperators({
    currentWorkspaceUserIds: workspaceMemberIds,
    canManageMembers,
  });
  const invites = await prisma.workspaceInvite.findMany({
    where: {
      workspaceId: workspace.id,
    },
    orderBy: [{ createdAt: "desc" }],
    include: {
      invitedByUser: {
        select: {
          id: true,
          email: true,
          name: true,
        },
      },
      acceptedByUser: {
        select: {
          id: true,
          email: true,
          name: true,
        },
      },
    },
  });

  return {
    workspace: {
      id: workspace.id,
      slug: workspace.slug,
      name: workspace.name,
      memberCount: workspace.memberships.length,
      currentUserWorkspaceRole: access.workspaceRole,
      canManageMembers,
    },
    members: workspace.memberships.map((membership) => {
      const isCurrentUser = membership.user.id === access.userId;
      const immutableOwner = membership.role === "OWNER";
      const canChangeRole = canManageMembers && !immutableOwner;
      const canRemove = canManageMembers && !immutableOwner && !isCurrentUser;

      return {
        membershipId: membership.id,
        userId: membership.user.id,
        email: membership.user.email,
        name: membership.user.name,
        role: membership.role,
        userRole: membership.user.role,
        isDefault: membership.isDefault,
        isCurrentUser,
        canChangeRole,
        canRemove,
        createdAt: isoDateTimeString(membership.createdAt) || "",
      } satisfies WorkspaceMemberSummary;
    }),
    invites: invites.map((invite) => toWorkspaceInviteSummary(invite, canManageMembers)),
    knownOperators,
  };
}

export async function addWorkspaceMember(
  access: WorkspaceAccessContext,
  input: {
    email: string;
    role: "ADMIN" | "MEMBER";
  },
) {
  if (!canManageWorkspaceMembers(access)) {
    throw new Error("Only workspace owners can manage members.");
  }

  const email = normalizeEmail(input.email);
  if (!email) {
    throw new Error("Member email is required.");
  }

  return prisma.$transaction(async (tx) => {
    const existingUser = await tx.user.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
      },
    });

    if (!existingUser) {
      throw new Error("That operator has not signed in yet. Ask them to sign in once before adding them.");
    }

    const duplicateMembership = await tx.membership.findFirst({
      where: {
        userId: existingUser.id,
        workspaceId: access.workspaceId,
      },
      select: { id: true },
    });

    if (duplicateMembership) {
      throw new Error("That operator is already a member of this workspace.");
    }

    const existingMemberships = await tx.membership.count({
      where: {
        userId: existingUser.id,
      },
    });

    const membership = await tx.membership.create({
      data: {
        userId: existingUser.id,
        workspaceId: access.workspaceId,
        role: input.role,
        isDefault: existingMemberships === 0,
      },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            name: true,
            role: true,
          },
        },
      },
    });

    if (existingMemberships > 0) {
      await ensureUserDefaultWorkspaceMembership(tx, existingUser.id);
    }

    return {
      membershipId: membership.id,
      userId: membership.user.id,
      email: membership.user.email,
      name: membership.user.name,
      role: membership.role,
      userRole: membership.user.role,
      isDefault: membership.isDefault,
      isCurrentUser: membership.user.id === access.userId,
      canChangeRole: membership.role !== "OWNER",
      canRemove: membership.role !== "OWNER" && membership.user.id !== access.userId,
      createdAt: isoDateTimeString(membership.createdAt) || "",
    } satisfies WorkspaceMemberSummary;
  });
}

export async function updateWorkspaceMemberRole(
  access: WorkspaceAccessContext,
  membershipId: string,
  role: "ADMIN" | "MEMBER",
) {
  if (!canManageWorkspaceMembers(access)) {
    throw new Error("Only workspace owners can manage members.");
  }

  return prisma.$transaction(async (tx) => {
    const membership = await getWorkspaceMembershipForMutation(tx, access.workspaceSlug, membershipId);

    if (!membership) {
      throw new Error("Workspace member not found.");
    }

    if (membership.role === "OWNER") {
      throw new Error("Owner memberships cannot be changed in this workspace.");
    }

    const updatedMembership = await tx.membership.update({
      where: {
        id: membership.id,
      },
      data: {
        role,
      },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            name: true,
            role: true,
          },
        },
      },
    });

    return {
      membershipId: updatedMembership.id,
      userId: updatedMembership.user.id,
      email: updatedMembership.user.email,
      name: updatedMembership.user.name,
      role: updatedMembership.role,
      userRole: updatedMembership.user.role,
      isDefault: updatedMembership.isDefault,
      isCurrentUser: updatedMembership.user.id === access.userId,
      canChangeRole: updatedMembership.role !== "OWNER",
      canRemove: updatedMembership.role !== "OWNER" && updatedMembership.user.id !== access.userId,
      createdAt: isoDateTimeString(updatedMembership.createdAt) || "",
    } satisfies WorkspaceMemberSummary;
  });
}

export async function removeWorkspaceMember(
  access: WorkspaceAccessContext,
  membershipId: string,
) {
  if (!canManageWorkspaceMembers(access)) {
    throw new Error("Only workspace owners can manage members.");
  }

  return prisma.$transaction(async (tx) => {
    const membership = await getWorkspaceMembershipForMutation(tx, access.workspaceSlug, membershipId);

    if (!membership) {
      throw new Error("Workspace member not found.");
    }

    if (membership.role === "OWNER") {
      throw new Error("Owner memberships cannot be removed in this workspace.");
    }

    if (membership.user.id === access.userId) {
      throw new Error("You cannot remove yourself from this workspace.");
    }

    await tx.membership.delete({
      where: {
        id: membership.id,
      },
    });

    await ensureUserDefaultWorkspaceMembership(tx, membership.user.id);

    return {
      removedMembershipId: membership.id,
      removedUserId: membership.user.id,
      removedEmail: membership.user.email,
    };
  });
}

export const WORKSPACE_MEMBER_ROLE_OPTIONS = ["ADMIN", "MEMBER"] as const;

export type WorkspaceMemberRoleOption = (typeof WORKSPACE_MEMBER_ROLE_OPTIONS)[number];

export async function getActiveWorkspaceInviteForEmail(email: string) {
  const normalizedEmail = normalizeEmail(email);

  if (!normalizedEmail) {
    return null;
  }

  const invite = await prisma.workspaceInvite.findFirst({
    where: {
      email: normalizedEmail,
      status: "PENDING",
      expiresAt: {
        gt: new Date(),
      },
    },
    orderBy: [{ createdAt: "desc" }],
    include: {
      workspace: {
        select: {
          id: true,
          slug: true,
          name: true,
        },
      },
    },
  });

  if (!invite) {
    return null;
  }

  return invite;
}

export async function createWorkspaceInvite(
  access: WorkspaceAccessContext,
  input: {
    email: string;
    role: WorkspaceMemberRoleOption;
  },
) {
  if (!canManageWorkspaceMembers(access)) {
    throw new Error("Only workspace owners can manage members.");
  }

  const email = normalizeEmail(input.email);
  if (!email) {
    throw new Error("Invite email is required.");
  }

  return prisma.$transaction(async (tx) => {
    const existingMembership = await tx.membership.findFirst({
      where: {
        workspaceId: access.workspaceId,
        user: {
          email,
        },
      },
      select: { id: true },
    });

    if (existingMembership) {
      throw new Error("That operator already belongs to this workspace.");
    }

    const pendingInvite = await tx.workspaceInvite.findFirst({
      where: {
        workspaceId: access.workspaceId,
        email,
        status: "PENDING",
        expiresAt: {
          gt: new Date(),
        },
      },
      select: { id: true },
    });

    if (pendingInvite) {
      throw new Error("An active invite already exists for that email.");
    }

    const invite = await tx.workspaceInvite.create({
      data: {
        token: buildInviteToken(),
        email,
        workspaceId: access.workspaceId,
        role: input.role,
        invitedByUserId: access.userId,
        expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 7),
      },
      include: {
        invitedByUser: {
          select: {
            id: true,
            email: true,
            name: true,
          },
        },
        acceptedByUser: {
          select: {
            id: true,
            email: true,
            name: true,
          },
        },
      },
    });

    return toWorkspaceInviteSummary(invite, true);
  });
}

export async function revokeWorkspaceInvite(
  access: WorkspaceAccessContext,
  inviteId: string,
) {
  if (!canManageWorkspaceMembers(access)) {
    throw new Error("Only workspace owners can manage members.");
  }

  return prisma.$transaction(async (tx) => {
    const invite = await tx.workspaceInvite.findFirst({
      where: {
        id: inviteId,
        workspaceId: access.workspaceId,
      },
      include: {
        invitedByUser: {
          select: {
            id: true,
            email: true,
            name: true,
          },
        },
        acceptedByUser: {
          select: {
            id: true,
            email: true,
            name: true,
          },
        },
      },
    });

    if (!invite) {
      throw new Error("Workspace invite not found.");
    }

    if (invite.status !== "PENDING" || isInviteExpired(invite.expiresAt)) {
      throw new Error("Only active invites can be revoked.");
    }

    const revokedInvite = await tx.workspaceInvite.update({
      where: {
        id: invite.id,
      },
      data: {
        status: "REVOKED",
        revokedAt: new Date(),
      },
      include: {
        invitedByUser: {
          select: {
            id: true,
            email: true,
            name: true,
          },
        },
        acceptedByUser: {
          select: {
            id: true,
            email: true,
            name: true,
          },
        },
      },
    });

    return toWorkspaceInviteSummary(revokedInvite, true);
  });
}

export async function refreshWorkspaceInvite(
  access: WorkspaceAccessContext,
  inviteId: string,
) {
  if (!canManageWorkspaceMembers(access)) {
    throw new Error("Only workspace owners can manage members.");
  }

  return prisma.$transaction(async (tx) => {
    const invite = await tx.workspaceInvite.findFirst({
      where: {
        id: inviteId,
        workspaceId: access.workspaceId,
      },
      include: {
        invitedByUser: {
          select: {
            id: true,
            email: true,
            name: true,
          },
        },
        acceptedByUser: {
          select: {
            id: true,
            email: true,
            name: true,
          },
        },
      },
    });

    if (!invite) {
      throw new Error("Workspace invite not found.");
    }

    if (invite.status === "ACCEPTED") {
      throw new Error("Accepted invites cannot be refreshed.");
    }

    if (invite.status === "PENDING" && !isInviteExpired(invite.expiresAt)) {
      await tx.workspaceInvite.update({
        where: {
          id: invite.id,
        },
        data: {
          status: "REVOKED",
          revokedAt: new Date(),
        },
      });
    }

    if (invite.status === "EXPIRED" || (invite.status === "PENDING" && isInviteExpired(invite.expiresAt))) {
      await tx.workspaceInvite.update({
        where: {
          id: invite.id,
        },
        data: {
          status: "EXPIRED",
        },
      });
    }

    const refreshedInvite = await tx.workspaceInvite.create({
      data: {
        token: buildInviteToken(),
        email: invite.email,
        workspaceId: invite.workspaceId,
        role: invite.role,
        invitedByUserId: access.userId,
        expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 7),
      },
      include: {
        invitedByUser: {
          select: {
            id: true,
            email: true,
            name: true,
          },
        },
        acceptedByUser: {
          select: {
            id: true,
            email: true,
            name: true,
          },
        },
      },
    });

    return toWorkspaceInviteSummary(refreshedInvite, true);
  });
}

export async function getWorkspaceInvitePreview(token: string): Promise<WorkspaceInvitePreview | null> {
  const invite = await prisma.workspaceInvite.findUnique({
    where: { token },
    include: {
      workspace: {
        select: {
          id: true,
          slug: true,
          name: true,
        },
      },
      invitedByUser: {
        select: {
          id: true,
          email: true,
          name: true,
        },
      },
    },
  });

  if (!invite) {
    return null;
  }

  const status =
    invite.status === "PENDING" && isInviteExpired(invite.expiresAt) ? "EXPIRED" : invite.status;

  return {
    inviteId: invite.id,
    token: invite.token,
    email: invite.email,
    role: invite.role,
    status,
    expiresAt: isoDateTimeString(invite.expiresAt) || "",
    acceptedAt: isoDateTimeString(invite.acceptedAt),
    workspace: invite.workspace,
    invitedBy: {
      userId: invite.invitedByUser.id,
      email: invite.invitedByUser.email,
      name: invite.invitedByUser.name,
    },
  };
}

export async function acceptWorkspaceInvite(userId: string, token: string) {
  return prisma.$transaction(async (tx) => {
    const invite = await tx.workspaceInvite.findUnique({
      where: { token },
      include: {
        workspace: {
          select: {
            id: true,
            slug: true,
            name: true,
            type: true,
            _count: {
              select: {
                memberships: true,
              },
            },
          },
        },
      },
    });

    if (!invite) {
      throw new Error("Workspace invite not found.");
    }

    if (invite.status === "REVOKED") {
      throw new Error("This workspace invite has already been revoked.");
    }

    if (invite.status === "ACCEPTED") {
      throw new Error("This workspace invite has already been accepted.");
    }

    if (isInviteExpired(invite.expiresAt)) {
      await tx.workspaceInvite.update({
        where: { id: invite.id },
        data: { status: "EXPIRED" },
      });
      throw new Error("This workspace invite has expired.");
    }

    const user = await tx.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
      },
    });

    if (!user) {
      throw new Error("User not found while accepting the workspace invite.");
    }

    if (normalizeEmail(user.email || "") !== invite.email) {
      throw new Error("This workspace invite was issued for another email address.");
    }

    const existingMembership = await tx.membership.findFirst({
      where: {
        userId,
        workspaceId: invite.workspaceId,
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

    const inviteAcceptedAt = new Date();
    let membership = existingMembership;

    if (!membership) {
      const membershipCount = await tx.membership.count({
        where: { userId },
      });

      membership = await tx.membership.create({
        data: {
          userId,
          workspaceId: invite.workspaceId,
          role: invite.role,
          isDefault: membershipCount === 0,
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

      if (membershipCount > 0) {
        await ensureUserDefaultWorkspaceMembership(tx, userId);
      }
    }

    await tx.workspaceInvite.update({
      where: {
        id: invite.id,
      },
      data: {
        status: "ACCEPTED",
        acceptedAt: inviteAcceptedAt,
        acceptedByUserId: userId,
      },
    });

    return {
      alreadyHadAccess: Boolean(existingMembership),
      membership: {
        membershipId: membership.id,
        workspaceId: membership.workspaceId,
        workspaceSlug: membership.workspace.slug,
        workspaceName: membership.workspace.name,
        workspaceType: membership.workspace.type,
        workspaceRole: membership.role,
        isDefault: membership.isDefault,
        memberCount: membership.workspace._count.memberships,
        pendingInviteCount: 0,
        joinedAt: isoDateTimeString(membership.createdAt) || "",
      } satisfies import("@/lib/workspaces").WorkspaceMembershipSummary,
    };
  });
}
