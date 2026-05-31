import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";

import { getWorkspaceTrackedSourceUpdateDetail } from "@/lib/monitoring-service";
import { requireWorkspaceAccess } from "@/lib/workspaces";

export const metadata: Metadata = {
  title: "Source update detail",
};

export default async function WorkspaceTrackedSourceUpdateDetailPage({
  params,
}: {
  params: Promise<{ workspaceSlug: string; sourceSlug: string; updateSlug: string }>;
}) {
  const { workspaceSlug, sourceSlug, updateSlug } = await params;
  await requireWorkspaceAccess({
    workspaceSlug,
    callbackUrl: `/app/workspaces/${encodeURIComponent(workspaceSlug)}/tracked-sources/${encodeURIComponent(sourceSlug)}/updates/${encodeURIComponent(updateSlug)}`,
  });

  const data = await getWorkspaceTrackedSourceUpdateDetail(sourceSlug, updateSlug);
  if (!data) {
    notFound();
  }

  const base = `/app/workspaces/${encodeURIComponent(workspaceSlug)}/tracked-sources/${encodeURIComponent(data.source.slug)}`;

  return (
    <div className="space-y-5">
      {/* Header */}
      <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[12px] font-medium text-muted-foreground">Source update</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground">
              {data.update.title}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${data.update.isPublic ? "bg-ok-soft text-ok" : "bg-secondary text-muted-foreground"}`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-current" />
                {data.update.isPublic ? "Public" : "Private"}
              </span>
              <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[12px] font-medium text-muted-foreground">
                {data.update.label}
              </span>
              <span className="text-sm tabular-nums text-muted-foreground">{data.update.date}</span>
            </div>
            <p className="mt-3 max-w-3xl text-[13px] leading-6 text-muted-foreground">
              {data.update.summary || "No summary was stored for this update."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href={`${base}/activity#updates`}
              className="inline-flex h-9 items-center rounded-md border border-input bg-card px-3 text-[13px] font-medium text-foreground transition hover:bg-muted"
            >
              Back to activity
            </Link>
            {data.update.isPublic ? (
              <Link
                href={`/updates/${encodeURIComponent(data.source.slug)}/${encodeURIComponent(data.update.slug)}`}
                className="inline-flex h-9 items-center rounded-md bg-primary px-3 text-[13px] font-medium text-primary-foreground transition hover:bg-primary/90"
              >
                Open public page
              </Link>
            ) : null}
          </div>
        </div>
      </section>

      <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
        {/* LEFT: body */}
        <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-foreground">Captured content</h2>
          <div className="mt-3 rounded-md border border-border bg-muted/40 p-4 text-sm leading-7 text-foreground">
            {data.update.bodyText ? (
              <div className="whitespace-pre-wrap">{data.update.bodyText}</div>
            ) : data.update.firstBodyLine ? (
              <p>{data.update.firstBodyLine}</p>
            ) : (
              <p className="text-muted-foreground">No body text was stored for this update.</p>
            )}
          </div>
        </section>

        {/* RIGHT: context + keywords + related */}
        <div className="space-y-5">
          <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-foreground">Source context</h2>
            <dl className="mt-3 space-y-2.5 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Tracked source</dt>
                <dd className="text-right font-medium text-foreground">{data.source.name}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Category</dt>
                <dd className="font-medium text-foreground">{data.source.category}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Timezone</dt>
                <dd className="font-medium text-foreground">{data.source.timezone}</dd>
              </div>
            </dl>
            <div className="mt-3 border-t border-border pt-3">
              <a
                href={data.update.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="text-[13px] font-medium text-primary hover:underline"
              >
                Open official source URL
              </a>
            </div>
          </section>

          <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-foreground">Keywords</h2>
            <div className="mt-3">
              <div className="text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">
                Matched on this update
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {data.update.matchedKeywords.length ? (
                  data.update.matchedKeywords.map((item) => (
                    <span
                      key={item}
                      className="rounded-full bg-accent px-2.5 py-0.5 text-[12px] font-medium text-accent-foreground"
                    >
                      {item}
                    </span>
                  ))
                ) : (
                  <span className="text-sm text-muted-foreground">No matched keywords were stored.</span>
                )}
              </div>
            </div>
            <div className="mt-3 border-t border-border pt-3">
              <div className="text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">
                Tracked on source
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {data.source.includeKeywords.length ? (
                  data.source.includeKeywords.map((item) => (
                    <span
                      key={item}
                      className="rounded-full bg-secondary px-2.5 py-0.5 text-[12px] font-medium text-muted-foreground"
                    >
                      {item}
                    </span>
                  ))
                ) : (
                  <span className="text-sm text-muted-foreground">No include keywords are configured.</span>
                )}
              </div>
            </div>
          </section>

          <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-foreground">Other updates</h2>
            <div className="mt-3 space-y-2">
              {data.relatedUpdates.length ? (
                data.relatedUpdates.map((item) => (
                  <div
                    key={item.slug}
                    className="rounded-md border border-border bg-muted/40 px-4 py-3"
                  >
                    <Link
                      href={`${base}/updates/${encodeURIComponent(item.slug)}`}
                      className="text-sm font-medium text-foreground hover:text-primary"
                    >
                      {item.title}
                    </Link>
                    <div className="mt-1 text-[12px] text-muted-foreground">
                      {item.label} · {item.isPublic ? "Public" : "Private"}
                    </div>
                  </div>
                ))
              ) : (
                <div className="rounded-md border border-dashed border-border bg-muted/40 px-4 py-8 text-center text-sm text-muted-foreground">
                  No related updates were found.
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
