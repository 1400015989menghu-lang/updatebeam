import Link from "next/link";
import type { Metadata } from "next";

import { getWorkspaceDashboardData } from "@/lib/workspace-dashboard";
import { requireWorkspaceAccess } from "@/lib/workspaces";

export const metadata: Metadata = {
  title: "Workspace",
};

type Tone = "ok" | "warn" | "danger" | "info" | "soft" | "accent";

const TONE_CLASS: Record<Tone, string> = {
  ok: "bg-ok-soft text-ok",
  warn: "bg-warn-soft text-warn",
  danger: "bg-danger-soft text-danger",
  info: "bg-info-soft text-info",
  soft: "bg-secondary text-muted-foreground",
  accent: "bg-accent text-accent-foreground",
};

function Pill({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${TONE_CLASS[tone]}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {children}
    </span>
  );
}

function humanize(value: string) {
  if (!value) {
    return "—";
  }
  const lower = value.toLowerCase().replace(/_/g, " ");
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

function reviewStatusMeta(status: string): { label: string; tone: Tone } {
  switch (status) {
    case "resolved":
      return { label: "Resolved", tone: "ok" };
    case "reviewing":
      return { label: "Reviewing", tone: "warn" };
    case "dismissed":
      return { label: "Dismissed", tone: "soft" };
    case "open":
      return { label: "Open", tone: "info" };
    default:
      return { label: humanize(status), tone: "info" };
  }
}

function runStatusMeta(status: string): { label: string; tone: Tone } {
  switch (status) {
    case "success":
      return { label: "Succeeded", tone: "ok" };
    case "review_required":
      return { label: "Review required", tone: "warn" };
    case "failed":
      return { label: "Failed", tone: "danger" };
    case "timeout":
      return { label: "Timed out", tone: "danger" };
    case "unsupported":
      return { label: "Unsupported", tone: "danger" };
    case "running":
      return { label: "Running", tone: "info" };
    default:
      return { label: humanize(status), tone: "soft" };
  }
}

export default async function WorkspaceDashboardPage({
  params,
}: {
  params: Promise<{ workspaceSlug: string }>;
}) {
  const { workspaceSlug } = await params;
  const [access, dashboard] = await Promise.all([
    requireWorkspaceAccess({
      workspaceSlug,
      callbackUrl: `/app/workspaces/${encodeURIComponent(workspaceSlug)}`,
    }),
    getWorkspaceDashboardData(),
  ]);

  const base = `/app/workspaces/${encodeURIComponent(access.workspaceSlug)}`;

  const quickLinks = [
    { label: "Finance launchpad", href: `${base}/finance` },
    { label: "Review queue", href: "/internal/review-queue" },
    { label: "Source requests", href: `${base}/source-requests` },
    { label: "Feedback inbox", href: `${base}/feedback` },
    { label: "Members", href: `${base}/members` },
  ];

  return (
    <div className="space-y-5">
      {/* Action row */}
      <div className="flex flex-wrap justify-end gap-2">
        <Link
          href={`${base}/members`}
          className="inline-flex h-9 items-center rounded-md border border-input bg-card px-3 text-[13px] font-medium text-foreground transition hover:bg-muted"
        >
          Members
        </Link>
        <Link
          href={`${base}/finance`}
          className="inline-flex h-9 items-center rounded-md bg-primary px-3 text-[13px] font-medium text-primary-foreground transition hover:bg-primary/90"
        >
          Open finance
        </Link>
      </div>

      {/* KPI row */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {dashboard.stats.map((stat) => (
          <div
            key={stat.label}
            className="flex flex-col rounded-lg border border-border bg-card p-4 shadow-sm"
          >
            <div className="text-[12.5px] font-medium leading-snug text-muted-foreground">
              {stat.label}
            </div>
            <div className="mt-2.5 text-[22px] font-semibold tabular-nums text-foreground">
              {stat.value}
            </div>
            <p className="mt-2 text-[12.5px] leading-snug text-muted-foreground">
              {stat.description}
            </p>
          </div>
        ))}
      </div>

      <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
        {/* LEFT */}
        <div className="space-y-5">
          {/* Recent review work */}
          <section className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
            <div className="flex items-center justify-between border-b border-border px-5 py-3">
              <h2 className="text-sm font-semibold text-foreground">
                Recent review work
              </h2>
              <Link
                href="/internal/review-queue"
                className="text-[13px] font-medium text-primary hover:underline"
              >
                Open full queue
              </Link>
            </div>
            {dashboard.recentReviewItems.length ? (
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="bg-muted text-left text-[12px] uppercase tracking-[0.04em] text-muted-foreground">
                    <th className="px-5 py-2.5 font-semibold">Item</th>
                    <th className="px-3 py-2.5 font-semibold">Source</th>
                    <th className="px-3 py-2.5 font-semibold">Status</th>
                    <th className="px-5 py-2.5 text-right font-semibold">
                      Target date
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {dashboard.recentReviewItems.map((item) => {
                    const meta = reviewStatusMeta(item.status);
                    return (
                      <tr
                        key={item.id}
                        className="border-t border-border hover:bg-muted/50"
                      >
                        <td className="px-5 py-3">
                          <div className="font-medium text-foreground">
                            {item.summary}
                          </div>
                          <div className="mt-0.5 text-[12px] text-muted-foreground">
                            Priority: {humanize(item.priority)}
                          </div>
                        </td>
                        <td className="px-3 py-3 text-muted-foreground">
                          {item.sourceName}
                        </td>
                        <td className="px-3 py-3">
                          <Pill tone={meta.tone}>{meta.label}</Pill>
                        </td>
                        <td className="px-5 py-3 text-right tabular-nums text-muted-foreground">
                          {item.targetDate}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <div className="px-5 py-12 text-center text-sm text-muted-foreground">
                No review items are waiting right now.
              </div>
            )}
          </section>

          {/* Latest source runs */}
          <section className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
            <div className="flex items-center justify-between border-b border-border px-5 py-3">
              <h2 className="text-sm font-semibold text-foreground">
                Latest source runs
              </h2>
              <Link
                href={`${base}/tracked-sources`}
                className="text-[13px] font-medium text-primary hover:underline"
              >
                Open registry
              </Link>
            </div>
            {dashboard.recentRuns.length ? (
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="bg-muted text-left text-[12px] uppercase tracking-[0.04em] text-muted-foreground">
                    <th className="px-5 py-2.5 font-semibold">Source</th>
                    <th className="px-3 py-2.5 font-semibold">Status</th>
                    <th className="px-3 py-2.5 text-right font-semibold">
                      Updates
                    </th>
                    <th className="px-3 py-2.5 text-right font-semibold">
                      Reviews
                    </th>
                    <th className="px-5 py-2.5" />
                  </tr>
                </thead>
                <tbody>
                  {dashboard.recentRuns.map((run) => {
                    const meta = runStatusMeta(run.status);
                    return (
                      <tr
                        key={run.id}
                        className="border-t border-border hover:bg-muted/50"
                      >
                        <td className="px-5 py-3">
                          <div className="font-medium text-foreground">
                            {run.sourceName}
                          </div>
                          <div className="mt-0.5 text-[12px] tabular-nums text-muted-foreground">
                            Target {run.targetDate} · finished {run.finishedAt}
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <Pill tone={meta.tone}>{meta.label}</Pill>
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums text-foreground">
                          {run.updatedCount}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums text-foreground">
                          {run.reviewItemCount}
                        </td>
                        <td className="px-5 py-3 text-right">
                          <Link
                            href={`${base}/tracked-sources/${encodeURIComponent(run.sourceSlug)}/runs/${encodeURIComponent(run.id)}`}
                            className="text-[13px] font-medium text-primary hover:underline"
                          >
                            Open run
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <div className="px-5 py-12 text-center text-sm text-muted-foreground">
                No source runs have been recorded yet.
              </div>
            )}
          </section>

          {/* Flagged runs */}
          <section className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
            <div className="flex items-center justify-between border-b border-border px-5 py-3">
              <h2 className="text-sm font-semibold text-foreground">
                Flagged runs
              </h2>
              <Link
                href={`${base}/tracked-sources`}
                className="text-[13px] font-medium text-primary hover:underline"
              >
                Open registry
              </Link>
            </div>
            {dashboard.criticalRuns.length ? (
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="bg-muted text-left text-[12px] uppercase tracking-[0.04em] text-muted-foreground">
                    <th className="px-5 py-2.5 font-semibold">Source</th>
                    <th className="px-3 py-2.5 font-semibold">Status</th>
                    <th className="px-3 py-2.5 text-right font-semibold">
                      Reviews
                    </th>
                    <th className="px-5 py-2.5" />
                  </tr>
                </thead>
                <tbody>
                  {dashboard.criticalRuns.map((run) => {
                    const meta = runStatusMeta(run.status);
                    return (
                      <tr
                        key={run.id}
                        className="border-t border-border hover:bg-muted/50"
                      >
                        <td className="px-5 py-3">
                          <div className="font-medium text-foreground">
                            {run.sourceName}
                          </div>
                          <div className="mt-0.5 text-[12px] tabular-nums text-muted-foreground">
                            Target {run.targetDate} · finished {run.finishedAt}
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <Pill tone={meta.tone}>{meta.label}</Pill>
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums text-foreground">
                          {run.reviewItemCount}
                        </td>
                        <td className="px-5 py-3 text-right">
                          <Link
                            href={`${base}/tracked-sources/${encodeURIComponent(run.sourceSlug)}/runs/${encodeURIComponent(run.id)}`}
                            className="text-[13px] font-medium text-primary hover:underline"
                          >
                            Open run
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <div className="px-5 py-12 text-center text-sm text-muted-foreground">
                No flagged runs are waiting for follow-up.
              </div>
            )}
          </section>

          {/* Intake: source requests + feedback */}
          <div className="grid gap-5 lg:grid-cols-2">
            <section className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
              <div className="flex items-center justify-between border-b border-border px-5 py-3">
                <h2 className="text-sm font-semibold text-foreground">
                  Recent source requests
                </h2>
                <Link
                  href={`${base}/source-requests`}
                  className="text-[13px] font-medium text-primary hover:underline"
                >
                  Open inbox
                </Link>
              </div>
              {dashboard.recentSourceRequests.length ? (
                <ul className="divide-y divide-border">
                  {dashboard.recentSourceRequests.map((item) => {
                    const meta = reviewStatusMeta(item.status);
                    return (
                      <li key={item.id} className="px-5 py-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="truncate font-medium text-foreground">
                              {item.siteName}
                            </div>
                            <a
                              href={item.siteUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="mt-0.5 block truncate text-[12.5px] text-primary hover:underline"
                            >
                              {item.siteUrl}
                            </a>
                          </div>
                          <Pill tone={meta.tone}>{meta.label}</Pill>
                        </div>
                        <div className="mt-1 text-[12px] tabular-nums text-muted-foreground">
                          Created {item.createdAt}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="px-5 py-12 text-center text-sm text-muted-foreground">
                  No recent source requests.
                </div>
              )}
            </section>

            <section className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
              <div className="flex items-center justify-between border-b border-border px-5 py-3">
                <h2 className="text-sm font-semibold text-foreground">
                  Recent feedback
                </h2>
                <Link
                  href={`${base}/feedback`}
                  className="text-[13px] font-medium text-primary hover:underline"
                >
                  Open inbox
                </Link>
              </div>
              {dashboard.recentFeedbackItems.length ? (
                <ul className="divide-y divide-border">
                  {dashboard.recentFeedbackItems.map((item) => {
                    const meta = reviewStatusMeta(item.status);
                    return (
                      <li key={item.id} className="px-5 py-3">
                        <div className="flex items-start justify-between gap-3">
                          <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[12px] font-medium text-muted-foreground">
                            {humanize(item.type)}
                          </span>
                          <Pill tone={meta.tone}>{meta.label}</Pill>
                        </div>
                        <p className="mt-2 line-clamp-3 text-[13px] leading-6 text-foreground">
                          {item.message}
                        </p>
                        <div className="mt-1 text-[12px] tabular-nums text-muted-foreground">
                          Created {item.createdAt}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="px-5 py-12 text-center text-sm text-muted-foreground">
                  No recent feedback.
                </div>
              )}
            </section>
          </div>
        </div>

        {/* RIGHT */}
        <div className="space-y-5">
          {/* Pressure points / team inbox */}
          <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-foreground">
              Pressure points
            </h2>
            <p className="mt-1 text-[12.5px] text-muted-foreground">
              Queues linked from this workspace that need attention.
            </p>
            <div className="mt-3 space-y-2">
              {dashboard.inboxSummary.map((item) => {
                const href =
                  item.key === "source-requests"
                    ? `${base}/source-requests`
                    : item.key === "feedback"
                      ? `${base}/feedback`
                      : "/internal/review-queue";
                return (
                  <Link
                    key={item.label}
                    href={href}
                    className="flex items-center justify-between rounded-md border border-border bg-muted/40 px-3 py-2.5 transition hover:border-accent-border hover:bg-card"
                  >
                    <span className="text-[13px] font-medium text-foreground">
                      {item.label}
                    </span>
                    <span className="text-lg font-semibold tabular-nums text-foreground">
                      {item.value}
                    </span>
                  </Link>
                );
              })}
            </div>
          </section>

          {/* Review backlog by source */}
          <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-foreground">
                Review backlog by source
              </h2>
              <Link
                href="/internal/review-queue"
                className="text-[13px] font-medium text-primary hover:underline"
              >
                Queue
              </Link>
            </div>
            <div className="mt-3 space-y-2">
              {dashboard.reviewBacklogBySource.length ? (
                dashboard.reviewBacklogBySource.map((source) => (
                  <div
                    key={source.sourceSlug}
                    className="rounded-md border border-border bg-muted/40 px-3 py-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-medium text-foreground">
                        {source.sourceName}
                      </span>
                      <div className="flex shrink-0 gap-1.5">
                        {source.openCount ? (
                          <Pill tone="danger">{source.openCount} open</Pill>
                        ) : null}
                        {source.reviewingCount ? (
                          <Pill tone="warn">
                            {source.reviewingCount} reviewing
                          </Pill>
                        ) : null}
                      </div>
                    </div>
                    <p className="mt-1 text-[12px] tabular-nums text-muted-foreground">
                      Latest target {source.latestTargetDate}
                    </p>
                  </div>
                ))
              ) : (
                <p className="rounded-md border border-border bg-muted/40 px-3 py-6 text-center text-sm text-muted-foreground">
                  No review backlog building right now.
                </p>
              )}
            </div>
          </section>

          {/* Sources needing attention */}
          <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-foreground">
              Sources needing attention
            </h2>
            <div className="mt-3 space-y-2">
              {dashboard.attentionSources.length ? (
                dashboard.attentionSources.map((source) => {
                  const meta = runStatusMeta(source.latestStatus);
                  return (
                    <Link
                      key={source.sourceSlug}
                      href={`${base}/tracked-sources/${encodeURIComponent(source.sourceSlug)}/activity`}
                      className="block rounded-md border border-border bg-muted/40 px-3 py-2.5 transition hover:border-accent-border hover:bg-card"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-medium text-foreground">
                          {source.sourceName}
                        </span>
                        <Pill tone={meta.tone}>{meta.label}</Pill>
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {source.openReviewCount ? (
                          <Pill tone="danger">
                            {source.openReviewCount} open
                          </Pill>
                        ) : null}
                        {source.reviewingCount ? (
                          <Pill tone="warn">
                            {source.reviewingCount} reviewing
                          </Pill>
                        ) : null}
                      </div>
                    </Link>
                  );
                })
              ) : (
                <p className="rounded-md border border-border bg-muted/40 px-3 py-6 text-center text-sm text-muted-foreground">
                  No sources showing recent pressure.
                </p>
              )}
            </div>
          </section>

          {/* Quick links */}
          <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-foreground">
              Quick links
            </h2>
            <div className="mt-3 flex flex-col gap-2">
              {quickLinks.map((link) => (
                <Link
                  key={link.label}
                  href={link.href}
                  className="flex items-center justify-between rounded-md border border-border bg-card px-3 py-2.5 text-[13px] font-medium text-foreground transition hover:border-accent-border hover:bg-muted"
                >
                  {link.label}
                  <span className="text-muted-foreground">›</span>
                </Link>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
