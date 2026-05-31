import { redirect } from "next/navigation";

import { requireWorkspaceAccess } from "@/lib/workspaces";

export default async function AppHomePage() {
  const access = await requireWorkspaceAccess({
    callbackUrl: "/app",
  });

  redirect(`/app/workspaces/${encodeURIComponent(access.workspaceSlug)}`);
}
