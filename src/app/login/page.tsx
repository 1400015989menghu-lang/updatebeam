import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { SignInForm } from "@/components/auth/sign-in-form";
import { getInternalReviewAccessContext } from "@/lib/internal-review-access";
import { getWorkspaceAccessContext } from "@/lib/workspaces";

export const metadata: Metadata = {
  title: "Sign in",
};

function normalizeCallbackUrl(rawValue: string | undefined) {
  if (!rawValue || !rawValue.startsWith("/")) {
    return "/internal/review-queue";
  }

  return rawValue;
}

function extractWorkspaceSlugFromCallbackUrl(callbackUrl: string) {
  const match = callbackUrl.match(/^\/app\/workspaces\/([^/?#]+)/);
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

async function resolveAuthorizedCallbackUrl(
  callbackUrl: string,
  defaultWorkspaceSlug: string,
) {
  const targetWorkspaceSlug = extractWorkspaceSlugFromCallbackUrl(callbackUrl);

  if (!targetWorkspaceSlug) {
    return callbackUrl;
  }

  const targetAccess = await getWorkspaceAccessContext(targetWorkspaceSlug);

  if (targetAccess) {
    return callbackUrl;
  }

  return `/app/workspaces/${encodeURIComponent(defaultWorkspaceSlug)}`;
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string; error?: string }>;
}) {
  const params = await searchParams;
  const callbackUrl = normalizeCallbackUrl(params.callbackUrl);
  const access = await getInternalReviewAccessContext();

  if (access) {
    redirect(
      await resolveAuthorizedCallbackUrl(callbackUrl, access.workspaceSlug),
    );
  }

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
            Finance operations, reviewed and synced with confidence.
          </h2>
          <p className="mt-4 max-w-[44ch] text-sm leading-7 text-primary-foreground/75">
            Sign in to the internal workspace to process documents, confirm
            entries, and keep your accounting in sync.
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

      {/* Sign-in card */}
      <section className="grid place-items-center px-6 py-12">
        <div className="w-full max-w-[380px]">
          <div className="mb-2 flex items-center gap-3 lg:hidden">
            <span className="grid h-9 w-9 place-items-center rounded-md bg-primary text-[13px] font-bold text-primary-foreground">
              UB
            </span>
            <span className="text-sm font-semibold text-foreground">
              UpdateBeam
            </span>
          </div>

          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Sign in to your workspace
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Use your operator email and internal password to continue.
          </p>

          <div className="mt-7">
            <SignInForm callbackUrl={callbackUrl} initialError={params.error} />
          </div>

          <p className="mt-6 text-center text-[12.5px] text-muted-foreground">
            Trouble signing in? Contact your workspace owner for access.
          </p>
        </div>
      </section>
    </main>
  );
}
