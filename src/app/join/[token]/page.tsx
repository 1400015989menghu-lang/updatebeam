import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { AcceptWorkspaceInviteCard } from "@/components/workspace/accept-workspace-invite-card";
import { getServerAuthSession } from "@/lib/auth";
import { getWorkspaceInvitePreview } from "@/lib/workspace-admin";

export const metadata: Metadata = {
  title: "Accept invitation",
};

export default async function JoinWorkspaceInvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const invite = await getWorkspaceInvitePreview(token);

  if (!invite) {
    notFound();
  }

  const session = await getServerAuthSession();

  const highlights = [
    "Document review & confirmation control",
    "Customer & supplier master data",
    "Audited SQL synchronisation",
  ];

  return (
    <main className="grid min-h-screen bg-background lg:grid-cols-[1.1fr_1fr]">
      {/* Brand panel */}
      <aside className="hidden flex-col justify-between bg-primary px-12 py-14 text-primary-foreground lg:flex">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-md bg-primary-foreground/15 text-[15px] font-bold">
            UB
          </span>
          <span className="text-base font-semibold">UpdateBeam</span>
        </div>

        <div>
          <h2 className="max-w-[18ch] text-[26px] font-semibold leading-snug">
            You&apos;ve been invited to a finance workspace.
          </h2>
          <p className="mt-4 max-w-[44ch] text-sm leading-7 text-primary-foreground/75">
            Join your team to review documents, confirm entries, and keep
            accounting in sync — securely and with a full audit trail.
          </p>
          <ul className="mt-6 space-y-2.5">
            {highlights.map((item) => (
              <li
                key={item}
                className="flex items-center gap-2.5 text-[13.5px] text-primary-foreground/90"
              >
                <span className="grid h-[18px] w-[18px] flex-none place-items-center rounded-full bg-primary-foreground/15 text-[11px]">
                  ✓
                </span>
                {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="text-[12.5px] text-primary-foreground/60">
          © 2026 UpdateBeam · Internal operator access
        </div>
      </aside>

      {/* Invitation card */}
      <section className="grid place-items-center px-6 py-12">
        <div className="w-full max-w-[440px]">
          <div className="mb-2 flex items-center gap-3 lg:hidden">
            <span className="grid h-9 w-9 place-items-center rounded-md bg-primary text-[13px] font-bold text-primary-foreground">
              UB
            </span>
            <span className="text-sm font-semibold text-foreground">
              UpdateBeam
            </span>
          </div>

          <AcceptWorkspaceInviteCard
            invite={invite}
            currentUserEmail={session?.user?.email || null}
          />
        </div>
      </section>
    </main>
  );
}
