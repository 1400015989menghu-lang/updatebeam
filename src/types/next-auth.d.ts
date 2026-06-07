import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: DefaultSession["user"] & {
      id: string;
      role: "ADMIN" | "MEMBER";
      internalReviewAccess: boolean;
      workspaceId?: string;
      workspaceSlug?: string;
      workspaceName?: string;
    };
  }

  interface User {
    role?: "ADMIN" | "MEMBER";
    internalReviewAccess?: boolean;
    workspaceId?: string;
    workspaceSlug?: string;
    workspaceName?: string;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    role?: "ADMIN" | "MEMBER";
    internalReviewAccess?: boolean;
    workspaceId?: string;
    workspaceSlug?: string;
    workspaceName?: string;
  }
}
