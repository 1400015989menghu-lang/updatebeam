import { FinanceNav } from "@/components/finance/finance-nav";
import { requireWorkspaceAccess } from "@/lib/workspaces";

export default async function FinanceLayout({
  children,
  params,
}: Readonly<{
  children: React.ReactNode;
  params: Promise<{ workspaceSlug: string }>;
}>) {
  const { workspaceSlug } = await params;
  await requireWorkspaceAccess({
    workspaceSlug,
    callbackUrl: `/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance`,
  });

  return (
    <div className="space-y-5">
      <div className="border-b border-border pb-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.07em] text-muted-foreground">
          Finance
        </p>
        <h1 className="mt-1 text-[22px] font-semibold tracking-tight text-foreground">
          Finance workbench
        </h1>
        <div className="mt-3">
          <FinanceNav workspaceSlug={workspaceSlug} />
        </div>
      </div>

      {children}
    </div>
  );
}
