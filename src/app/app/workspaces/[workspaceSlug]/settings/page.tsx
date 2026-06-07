import type { Metadata } from "next";
import Link from "next/link";

import { FinanceAutomationPolicyForm } from "@/components/finance/automation-policy-form";
import { FinanceSqlSettingsForm } from "@/components/finance/sql-settings-form";
import { WorkspaceSettingsForm } from "@/components/workspace/workspace-settings-form";
import { getWorkspaceSettingsData } from "@/lib/workspace-admin";
import { requireWorkspaceAccess } from "@/lib/workspaces";

export const metadata: Metadata = {
  title: "Workspace settings",
};

function workspaceTypeLabel(value: string) {
  switch (value) {
    case "TEAM":
      return "Team";
    case "PERSONAL":
      return "Personal";
    default:
      return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();
  }
}

export default async function WorkspaceSettingsPage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceSlug: string }>;
  searchParams?: Promise<{ returnTo?: string; returnLabel?: string }>;
}) {
  const { workspaceSlug } = await params;
  const resolved = (await searchParams) || {};
  const returnTo = resolved.returnTo || null;
  const returnLabel = resolved.returnLabel || "Back to customer confirmation";
  const access = await requireWorkspaceAccess({
    workspaceSlug,
    callbackUrl: `/app/workspaces/${encodeURIComponent(workspaceSlug)}/settings`,
  });
  const workspace = await getWorkspaceSettingsData(workspaceSlug);

  if (!workspace) {
    return null;
  }

  const canManage =
    access.workspaceRole === "OWNER" || access.workspaceRole === "ADMIN";

  const overview = [
    {
      label: "Workspace type",
      value: workspaceTypeLabel(workspace.type),
    },
    {
      label: "Members",
      value: String(workspace.memberCount),
    },
    {
      label: "Created",
      value: workspace.createdAt.slice(0, 10),
    },
    {
      label: "Last updated",
      value: workspace.updatedAt.slice(0, 10),
    },
  ];

  return (
    <div className="space-y-5">
      {/* Action row */}
      <div className="flex flex-wrap justify-end gap-2">
        {returnTo ? (
          <Link
            href={returnTo}
            className="inline-flex h-9 items-center rounded-md border border-warn/40 bg-warn-soft px-3 text-[13px] font-medium text-warn transition hover:bg-warn-soft/80"
          >
            {returnLabel}
          </Link>
        ) : null}
        <Link
          href={`/app/workspaces/${encodeURIComponent(workspaceSlug)}`}
          className="inline-flex h-9 items-center rounded-md border border-input bg-card px-3 text-[13px] font-medium text-foreground transition hover:bg-muted"
        >
          Back to overview
        </Link>
        <Link
          href={`/app/workspaces/${encodeURIComponent(workspaceSlug)}/members`}
          className="inline-flex h-9 items-center rounded-md border border-input bg-card px-3 text-[13px] font-medium text-foreground transition hover:bg-muted"
        >
          Open members
        </Link>
        <Link
          href="/app/workspaces"
          className="inline-flex h-9 items-center rounded-md border border-input bg-card px-3 text-[13px] font-medium text-foreground transition hover:bg-muted"
        >
          All workspaces
        </Link>
      </div>

      {/* Workspace identity card */}
      <section className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
        <div className="flex items-center justify-between border-b border-border px-5 py-3">
          <h2 className="text-sm font-semibold text-foreground">Workspace</h2>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-accent px-2.5 py-0.5 text-[12px] font-semibold text-accent-foreground">
            {workspaceTypeLabel(workspace.type)}
          </span>
        </div>
        <dl className="grid gap-px bg-border sm:grid-cols-2 lg:grid-cols-4">
          {overview.map((item) => (
            <div key={item.label} className="bg-card px-5 py-4">
              <dt className="text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">
                {item.label}
              </dt>
              <dd className="mt-1.5 text-base font-semibold tabular-nums text-foreground">
                {item.value}
              </dd>
            </div>
          ))}
        </dl>
        <div className="border-t border-border px-5 py-3">
          <span className="text-[12px] text-muted-foreground">
            Workspace ID anchor:{" "}
            <span className="font-medium text-foreground">{workspace.slug}</span>{" "}
            · This stable slug anchors links and cannot be changed.
          </span>
        </div>
      </section>

      <WorkspaceSettingsForm
        workspaceSlug={workspace.slug}
        initialName={workspace.name}
        canManage={canManage}
      />

      <FinanceSqlSettingsForm
        workspaceSlug={workspace.slug}
        canManage={canManage}
        financeSettings={workspace.financeSettings}
      />

      <FinanceAutomationPolicyForm
        workspaceSlug={workspace.slug}
        canManage={canManage}
        policy={{
          ...workspace.financeAutomationPolicy,
          highRiskConfirmationMode:
            workspace.financeAutomationPolicy.highRiskConfirmationMode as
              | "ACCOUNTANT_ONLY"
              | "ACCOUNTANT_OR_CUSTOMER",
        }}
      />
    </div>
  );
}
