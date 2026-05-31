import { createHash, timingSafeEqual } from "node:crypto";

import type { NextAuthOptions } from "next-auth";
import { getServerSession } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { getActiveWorkspaceInviteForEmail } from "@/lib/workspace-admin";
import { ensureUserWorkspaceMembership } from "@/lib/workspaces";

const credentialsSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

function buildDisplayName(email: string) {
  const localPart = email.split("@")[0]?.replace(/[._-]+/g, " ").trim();

  if (!localPart) {
    return "Internal operator";
  }

  return localPart
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function getInternalReviewAuthEmails() {
  const raw =
    process.env.AUTH_INTERNAL_REVIEW_EMAILS ||
    process.env.INTERNAL_REVIEW_EMAILS ||
    process.env.INTERNAL_REVIEW_EMAIL ||
    "";

  return [...new Set(raw.split(",").map((value) => normalizeEmail(value)).filter(Boolean))];
}

function getInternalReviewAuthPassword() {
  return (
    process.env.AUTH_INTERNAL_REVIEW_PASSWORD ||
    process.env.INTERNAL_REVIEW_PASSWORD ||
    ""
  );
}

function isPasswordValid(candidatePassword: string) {
  const configuredPassword = getInternalReviewAuthPassword();

  if (!configuredPassword) {
    return false;
  }

  const actualDigest = createHash("sha256").update(candidatePassword).digest();
  const expectedDigest = createHash("sha256").update(configuredPassword).digest();

  return timingSafeEqual(actualDigest, expectedDigest);
}

function isRecoverableWorkspaceProvisionError(error: unknown) {
  return (
    error instanceof Error &&
    error.message === "User not found while provisioning workspace."
  );
}

export function isInternalReviewAuthConfigured() {
  return getInternalReviewAuthEmails().length > 0 && Boolean(getInternalReviewAuthPassword());
}

export const authOptions: NextAuthOptions = {
  secret: process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET,
  pages: {
    signIn: "/login",
  },
  session: {
    strategy: "jwt",
  },
  providers: [
    CredentialsProvider({
      name: "Internal review",
      credentials: {
        email: {
          label: "Email",
          type: "email",
        },
        password: {
          label: "Password",
          type: "password",
        },
      },
      async authorize(rawCredentials) {
        const parsedCredentials = credentialsSchema.safeParse(rawCredentials);

        if (!parsedCredentials.success || !isInternalReviewAuthConfigured()) {
          return null;
        }

        const email = normalizeEmail(parsedCredentials.data.email);
        const configuredEmail = getInternalReviewAuthEmails().includes(email);

        if (!isPasswordValid(parsedCredentials.data.password)) {
          return null;
        }

        const pendingInvite = configuredEmail ? null : await getActiveWorkspaceInviteForEmail(email);

        if (!configuredEmail && !pendingInvite) {
          return null;
        }

        const user = await prisma.user.upsert({
          where: { email },
          update: {
            internalReviewAccess: true,
            role: configuredEmail ? "ADMIN" : "MEMBER",
            name: buildDisplayName(email),
          },
          create: {
            email,
            internalReviewAccess: true,
            role: configuredEmail ? "ADMIN" : "MEMBER",
            name: buildDisplayName(email),
          },
        });

        const membership = await ensureUserWorkspaceMembership(user.id);

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          internalReviewAccess: user.internalReviewAccess,
          workspaceId: membership.workspaceId,
          workspaceSlug: membership.workspace.slug,
          workspaceName: membership.workspace.name,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.role = user.role;
        token.internalReviewAccess = user.internalReviewAccess;
        token.workspaceId = user.workspaceId;
        token.workspaceSlug = user.workspaceSlug;
        token.workspaceName = user.workspaceName;
      }

      if (token.sub && !token.workspaceId) {
        try {
          const membership = await ensureUserWorkspaceMembership(token.sub);
          token.workspaceId = membership.workspaceId;
          token.workspaceSlug = membership.workspace.slug;
          token.workspaceName = membership.workspace.name;
        } catch (error) {
          if (!isRecoverableWorkspaceProvisionError(error)) {
            throw error;
          }

          delete token.workspaceId;
          delete token.workspaceSlug;
          delete token.workspaceName;
          delete token.role;
          delete token.internalReviewAccess;
        }
      }

      return token;
    },
    async session({ session, token }) {
      if (!session.user) {
        return session;
      }

      session.user.id = token.sub || "";
      session.user.role = token.role === "ADMIN" ? "ADMIN" : "MEMBER";
      session.user.internalReviewAccess = Boolean(token.internalReviewAccess);
      session.user.workspaceId =
        typeof token.workspaceId === "string" ? token.workspaceId : undefined;
      session.user.workspaceSlug =
        typeof token.workspaceSlug === "string" ? token.workspaceSlug : undefined;
      session.user.workspaceName =
        typeof token.workspaceName === "string" ? token.workspaceName : undefined;

      return session;
    },
  },
};

export function getServerAuthSession() {
  return getServerSession(authOptions);
}
