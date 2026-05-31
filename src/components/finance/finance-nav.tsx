"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

const financeNavItems = [
  {
    label: "Overview",
    href: (workspaceSlug: string) => `/app/workspaces/${workspaceSlug}/finance`,
    matchNested: false,
  },
  {
    label: "Master data",
    href: (workspaceSlug: string) =>
      `/app/workspaces/${workspaceSlug}/finance/contacts`,
    matchNested: true,
  },
  {
    label: "Documents",
    href: (workspaceSlug: string) =>
      `/app/workspaces/${workspaceSlug}/finance/documents`,
    matchNested: true,
  },
  {
    label: "Confirmation queue",
    href: (workspaceSlug: string) =>
      `/app/workspaces/${workspaceSlug}/finance/reviews`,
    matchNested: true,
  },
  {
    label: "Sync jobs",
    href: (workspaceSlug: string) =>
      `/app/workspaces/${workspaceSlug}/finance/sync-jobs`,
    matchNested: true,
  },
  {
    label: "AI workbench",
    href: (workspaceSlug: string) =>
      `/app/workspaces/${workspaceSlug}/finance/ai`,
    matchNested: true,
  },
] as const;

export function FinanceNav({ workspaceSlug }: { workspaceSlug: string }) {
  const pathname = usePathname();

  return (
    <nav className="flex flex-wrap gap-1">
      {financeNavItems.map((item) => {
        const href = item.href(workspaceSlug);
        const isActive = item.matchNested
          ? pathname === href || pathname.startsWith(`${href}/`)
          : pathname === href;

        return (
          <Link
            key={item.label}
            href={href}
            className={cn(
              "inline-flex items-center border-b-2 px-3 py-2 text-[13.5px] font-medium transition",
              isActive
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
