"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

type WorkspaceNavProps = {
  workspaceSlug: string;
};

type NavItem = {
  label: string;
  href: (workspaceSlug: string) => string;
  /** Match active state on nested routes too. */
  matchNested?: boolean;
};

type NavGroup = {
  label: string;
  items: NavItem[];
};

const navGroups: NavGroup[] = [
  {
    label: "Workspace",
    items: [
      {
        label: "Overview",
        href: (workspaceSlug) => `/app/workspaces/${workspaceSlug}`,
      },
      {
        label: "Finance",
        href: (workspaceSlug) => `/app/workspaces/${workspaceSlug}/finance`,
        matchNested: true,
      },
      {
        label: "Tracked sources",
        href: (workspaceSlug) => `/app/workspaces/${workspaceSlug}/tracked-sources`,
        matchNested: true,
      },
      {
        label: "Source requests",
        href: (workspaceSlug) => `/app/workspaces/${workspaceSlug}/source-requests`,
        matchNested: true,
      },
      {
        label: "Feedback",
        href: (workspaceSlug) => `/app/workspaces/${workspaceSlug}/feedback`,
        matchNested: true,
      },
      {
        label: "Members",
        href: (workspaceSlug) => `/app/workspaces/${workspaceSlug}/members`,
      },
      {
        label: "Settings",
        href: (workspaceSlug) => `/app/workspaces/${workspaceSlug}/settings`,
      },
    ],
  },
  {
    label: "Directory",
    items: [
      {
        label: "All workspaces",
        href: () => "/app/workspaces",
      },
      {
        label: "Operators",
        href: (workspaceSlug) => `/app/operators?workspaceSlug=${workspaceSlug}`,
      },
      {
        label: "Review queue",
        href: () => "/internal/review-queue",
        matchNested: true,
      },
    ],
  },
];

export function WorkspaceNav({ workspaceSlug }: WorkspaceNavProps) {
  const pathname = usePathname();

  return (
    <nav className="space-y-4">
      {navGroups.map((group) => (
        <div key={group.label}>
          <p className="px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
            {group.label}
          </p>
          <div className="space-y-0.5">
            {group.items.map((item) => {
              const href = item.href(workspaceSlug);
              const hrefPath = href.split("?")[0];
              const isActive = item.matchNested
                ? pathname === hrefPath || pathname.startsWith(`${hrefPath}/`)
                : pathname === hrefPath;

              return (
                <Link
                  key={item.label}
                  href={href}
                  className={cn(
                    "flex items-center rounded-md px-2.5 py-2 text-[13.5px] font-medium transition",
                    isActive
                      ? "bg-accent text-accent-foreground"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}
