import type { FinanceSyncStatus, Prisma } from "@prisma/client";
import Link from "next/link";

import { MasterSyncButton } from "@/components/finance/master-sync-button";
import { PaginatedTable } from "@/components/ui/pagination";
import { prisma } from "@/lib/prisma";

type BadgeTone = "soft" | "info" | "warn" | "ok" | "danger" | "accent";

const BADGE_TONE_CLASS: Record<BadgeTone, string> = {
  soft: "bg-secondary text-muted-foreground",
  info: "bg-info-soft text-info",
  warn: "bg-warn-soft text-warn",
  ok: "bg-ok-soft text-ok",
  danger: "bg-danger-soft text-danger",
  accent: "bg-accent text-accent-foreground",
};

const SYNC_STATUS_META: Record<string, { label: string; tone: BadgeTone }> = {
  DRAFT: { label: "Draft", tone: "soft" },
  PENDING: { label: "Pending", tone: "warn" },
  SYNCED: { label: "Synced", tone: "ok" },
  FAILED: { label: "Failed", tone: "danger" },
};

const ROLE_LABEL: Record<string, string> = {
  CUSTOMER: "Customer",
  SUPPLIER: "Supplier",
  BOTH: "Customer & Supplier",
};

function syncStatusMeta(value: string | null | undefined) {
  if (!value) {
    return { label: "Not synced", tone: "soft" as BadgeTone };
  }
  return (
    SYNC_STATUS_META[value] || { label: value, tone: "soft" as BadgeTone }
  );
}

function formatDateTime(value: Date | null | undefined) {
  return value ? value.toISOString().slice(0, 16).replace("T", " ") : "—";
}

function buildMasterDataHref(input: {
  workspaceSlug: string;
  source: string;
  q?: string;
  syncStatus?: string;
  returnTo?: string | null;
  returnLabel?: string | null;
}) {
  const params = new URLSearchParams({ source: input.source });
  if (input.q) params.set("q", input.q);
  if (input.syncStatus && input.syncStatus !== "all") {
    params.set("syncStatus", input.syncStatus);
  }
  if (input.returnTo) {
    params.set("returnTo", input.returnTo);
    params.set("returnLabel", input.returnLabel || "Back");
  }
  return `/app/workspaces/${encodeURIComponent(input.workspaceSlug)}/finance/contacts?${params.toString()}`;
}

function StatusPill({
  tone,
  children,
  dot = true,
}: {
  tone: BadgeTone;
  children: React.ReactNode;
  dot?: boolean;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${BADGE_TONE_CLASS[tone]}`}
    >
      {dot ? <span className="h-1.5 w-1.5 rounded-full bg-current" /> : null}
      {children}
    </span>
  );
}

export default async function FinanceContactsPage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceSlug: string }>;
  searchParams?: Promise<{
    source?: string;
    q?: string;
    syncStatus?: string;
    returnTo?: string;
    returnLabel?: string;
  }>;
}) {
  const { workspaceSlug } = await params;
  const resolved = (await searchParams) || {};
  const source = [
    "customer",
    "supplier",
    "all",
    "stock",
    "tax",
    "terms",
  ].includes(resolved.source || "")
    ? resolved.source || "customer"
    : "customer";
  const q = (resolved.q || "").trim();
  const syncStatus = ["DRAFT", "PENDING", "SYNCED", "FAILED"].includes(
    resolved.syncStatus || "",
  )
    ? (resolved.syncStatus as FinanceSyncStatus)
    : "all";
  const returnTo = resolved.returnTo || null;
  const returnLabel = resolved.returnLabel || "Back to customer confirmation";
  const returnQuery = returnTo
    ? `&${new URLSearchParams({
        returnTo,
        returnLabel,
      }).toString()}`
    : "";
  const contactWhere: Prisma.FinanceContactWhereInput = {
    active: true,
    ...(source === "customer"
      ? { contactType: "CUSTOMER" }
      : source === "supplier"
        ? { contactType: "SUPPLIER" }
        : source === "all"
          ? {}
          : { id: "__none__" }),
    ...(syncStatus !== "all" ? { syncStatus } : {}),
    ...(q
      ? {
          OR: [
            { code: { contains: q } },
            { name: { contains: q } },
            { email: { contains: q } },
            { taxNo: { contains: q } },
            { phone: { contains: q } },
          ],
        }
      : {}),
  };
  const stockWhere: Prisma.FinanceStockItemWhereInput = {
    active: true,
    ...(q
      ? {
          OR: [
            { code: { contains: q } },
            { description: { contains: q } },
            { taxCode: { contains: q } },
            { salesAccount: { contains: q } },
            { purchaseAccount: { contains: q } },
          ],
        }
      : {}),
  };
  const taxWhere: Prisma.FinanceTaxCodeWhereInput = {
    active: true,
    ...(q
      ? {
          OR: [{ code: { contains: q } }, { description: { contains: q } }],
        }
      : {}),
  };
  const termsWhere: Prisma.FinanceTermWhereInput = {
    active: true,
    ...(q
      ? {
          OR: [{ code: { contains: q } }, { description: { contains: q } }],
        }
      : {}),
  };

  const workspace = await prisma.workspace.findUnique({
    where: { slug: workspaceSlug },
    select: {
      id: true,
      financeSqlConnection: {
        select: {
          syncEnabled: true,
          lastSyncStatus: true,
          lastSyncFinishedAt: true,
        },
      },
      financeContacts: {
        where: contactWhere,
        orderBy: { updatedAt: "desc" },
        take: 20,
        select: {
          id: true,
          code: true,
          name: true,
          contactType: true,
          email: true,
          phone: true,
          taxNo: true,
          currencyCode: true,
          sqlObjectType: true,
          syncStatus: true,
          roleGroupKey: true,
          lastSyncedAt: true,
          updatedAt: true,
        },
      },
      financeStockItems: {
        where: stockWhere,
        orderBy: { updatedAt: "desc" },
        take: 20,
        select: {
          id: true,
          code: true,
          description: true,
          uom: true,
          taxCode: true,
          salesAccount: true,
          purchaseAccount: true,
          lastSyncedAt: true,
        },
      },
      financeTaxCodes: {
        where: taxWhere,
        orderBy: { updatedAt: "desc" },
        take: 20,
        select: {
          id: true,
          code: true,
          description: true,
          rateText: true,
          lastSyncedAt: true,
        },
      },
      financeTerms: {
        where: termsWhere,
        orderBy: { updatedAt: "desc" },
        take: 20,
        select: {
          id: true,
          code: true,
          description: true,
          lastSyncedAt: true,
        },
      },
    },
  });
  const dualRoleKeys = new Set(
    (
      await prisma.financeContact.groupBy({
        by: ["roleGroupKey"],
        where: {
          workspaceId: workspace?.id || "",
          active: true,
          roleGroupKey: { not: null },
        },
        _count: { roleGroupKey: true },
      })
    )
      .filter((row) => row._count.roleGroupKey > 1 && row.roleGroupKey)
      .map((row) => row.roleGroupKey as string),
  );

  const contacts = workspace?.financeContacts || [];
  const stockItems = workspace?.financeStockItems || [];
  const taxCodes = workspace?.financeTaxCodes || [];
  const terms = workspace?.financeTerms || [];
  const stockItemsCount = stockItems.length;
  const taxCodesCount = taxCodes.length;
  const termsCount = terms.length;
  const connection = workspace?.financeSqlConnection || null;
  const lastSyncMeta = connection?.syncEnabled
    ? syncStatusMeta(connection.lastSyncStatus)
    : { label: "Sync off", tone: "soft" as BadgeTone };

  const tabs = [
    { value: "customer", label: "Customers" },
    { value: "supplier", label: "Suppliers" },
    { value: "all", label: "All counterparties" },
    { value: "stock", label: "Stock items" },
    { value: "tax", label: "Tax codes" },
    { value: "terms", label: "Payment terms" },
  ] as const;
  const activeTitle =
    tabs.find((tab) => tab.value === source)?.label || "Customers";

  const summary = [
    { label: "Customers / Suppliers", value: contacts.length, isCount: true },
    { label: "Stock items", value: stockItemsCount, isCount: true },
    { label: "Tax codes", value: taxCodesCount, isCount: true },
    { label: "Payment terms", value: termsCount, isCount: true },
  ];

  return (
    <div className="space-y-5">
      {/* Sync status line + action */}
      <section className="rounded-lg border border-border bg-card p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 text-[13px] text-muted-foreground">
            <StatusPill tone={lastSyncMeta.tone}>
              {lastSyncMeta.label}
            </StatusPill>
            <span>
              {connection?.lastSyncFinishedAt
                ? `Last synced ${formatDateTime(connection.lastSyncFinishedAt)} from the accounting system`
                : "SQL remains the source of truth for all master data."}
            </span>
          </div>
          <MasterSyncButton
            workspaceSlug={workspaceSlug}
            disabled={!connection}
          />
        </div>
        {returnTo ? (
          <div className="mt-3">
            <Link
              href={returnTo}
              className="inline-flex h-9 items-center rounded-md border border-warn/40 bg-warn-soft px-3 text-[13px] font-medium text-warn transition hover:bg-warn-soft/70"
            >
              {returnLabel}
            </Link>
          </div>
        ) : null}
      </section>

      {/* Summary cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {summary.map((item) => (
          <div
            key={item.label}
            className="rounded-lg border border-border bg-card p-4 shadow-sm"
          >
            <div className="text-[12.5px] font-medium leading-snug text-muted-foreground">
              {item.label}
            </div>
            <div className="mt-2 text-[22px] font-semibold tabular-nums text-foreground">
              {item.value}
            </div>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((tab) => (
          <Link
            key={tab.value}
            href={`${buildMasterDataHref({
              workspaceSlug,
              source: tab.value,
              q,
              syncStatus,
              returnTo,
              returnLabel,
            })}${returnQuery && !returnTo ? returnQuery : ""}`}
            className={`inline-flex items-center rounded-md border px-3 py-1.5 text-[13px] font-medium transition ${
              source === tab.value
                ? "border-primary bg-primary text-primary-foreground"
                : "border-input bg-card text-foreground hover:bg-muted"
            }`}
          >
            {tab.label}
          </Link>
        ))}
      </div>

      <section className="rounded-lg border border-border bg-card p-4 shadow-sm">
        <form className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_180px_auto]">
          <input type="hidden" name="source" value={source} />
          {returnTo ? <input type="hidden" name="returnTo" value={returnTo} /> : null}
          {returnLabel ? (
            <input type="hidden" name="returnLabel" value={returnLabel} />
          ) : null}
          <label className="space-y-1.5">
            <span className="block text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">
              Search
            </span>
            <input
              name="q"
              defaultValue={q}
              placeholder="Search by code, name, tax, or email"
              className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20"
            />
          </label>
          <label className="space-y-1.5">
            <span className="block text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">
              Sync status
            </span>
            <select
              name="syncStatus"
              defaultValue={syncStatus}
              disabled={!["customer", "supplier", "all"].includes(source)}
              className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20 disabled:bg-muted disabled:text-muted-foreground"
            >
              <option value="all">All statuses</option>
              <option value="DRAFT">Draft</option>
              <option value="PENDING">Pending</option>
              <option value="SYNCED">Synced</option>
              <option value="FAILED">Failed</option>
            </select>
          </label>
          <div className="flex items-end gap-2">
            <button
              type="submit"
              className="inline-flex h-10 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition hover:bg-primary/90"
            >
              Apply filters
            </button>
            <Link
              href={buildMasterDataHref({
                workspaceSlug,
                source,
                returnTo,
                returnLabel,
              })}
              className="inline-flex h-10 items-center rounded-md border border-input bg-card px-4 text-sm font-medium text-foreground transition hover:bg-muted"
            >
              Reset
            </Link>
          </div>
        </form>
      </section>

      {/* Read-only notice */}
      <div className="rounded-md border border-info/40 bg-info-soft px-4 py-3 text-[13px] text-info">
        Master data is read-only here. To add or correct a customer or supplier,
        maintain it in the source SQL account first, then run “Sync from SQL” to
        pull the latest records into this workspace.
      </div>

      {/* Contacts table */}
      <section className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
        <div className="flex items-center justify-between border-b border-border px-5 py-3">
          <h2 className="text-sm font-semibold text-foreground">
            {activeTitle}
          </h2>
        </div>
        {["customer", "supplier", "all"].includes(source) ? (
          <PaginatedTable
            colSpan={9}
            initialPageSize={20}
            emptyState="No SQL master data has been cached for this filter yet. Run “Sync from SQL” to pull records from the accounting system."
            head={
            <tr className="bg-muted text-left text-[12px] uppercase tracking-[0.04em] text-muted-foreground">
              <th className="px-4 py-3 font-semibold">Code</th>
              <th className="px-4 py-3 font-semibold">Name</th>
              <th className="px-4 py-3 font-semibold">Role</th>
              <th className="px-4 py-3 font-semibold">Email</th>
              <th className="px-4 py-3 font-semibold">Tax no</th>
              <th className="px-4 py-3 font-semibold">Currency</th>
              <th className="px-4 py-3 font-semibold">Sync status</th>
              <th className="px-4 py-3 font-semibold">Last synced</th>
              <th className="px-4 py-3" />
            </tr>
            }
            rows={contacts.map((row) => {
            const meta = syncStatusMeta(row.syncStatus);
            const dualRole =
              row.roleGroupKey && dualRoleKeys.has(row.roleGroupKey);
            return (
              <tr
                key={row.id}
                className="border-t border-border hover:bg-muted/50"
              >
                <td className="px-4 py-3 font-medium tabular-nums text-foreground">
                  {row.code}
                </td>
                <td className="px-4 py-3 text-foreground">
                  <div className="font-medium">{row.name}</div>
                  {dualRole ? (
                    <div className="mt-0.5 text-[12px] text-muted-foreground">
                      Also exists in the opposite role
                    </div>
                  ) : null}
                </td>
                <td className="px-4 py-3">
                  <StatusPill tone="info" dot={false}>
                    {ROLE_LABEL[row.contactType] || row.contactType}
                  </StatusPill>
                </td>
                <td className="max-w-[200px] truncate px-4 py-3 text-muted-foreground">
                  {row.email || "—"}
                </td>
                <td className="px-4 py-3 tabular-nums text-foreground">
                  {row.taxNo || "—"}
                </td>
                <td className="px-4 py-3 text-foreground">
                  {row.currencyCode || "—"}
                </td>
                <td className="px-4 py-3">
                  <StatusPill tone={meta.tone}>{meta.label}</StatusPill>
                </td>
                <td className="px-4 py-3 tabular-nums text-muted-foreground">
                  {formatDateTime(row.lastSyncedAt)}
                </td>
                <td className="px-4 py-3 text-right">
                  <Link
                    href={`/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance/contacts/${encodeURIComponent(row.id)}${returnTo ? `?${new URLSearchParams({ returnTo, returnLabel }).toString()}` : ""}`}
                    className="text-[13px] font-medium text-primary hover:underline"
                  >
                    View
                  </Link>
                </td>
              </tr>
            );
            })}
          />
        ) : null}
        {source === "stock" ? (
          <PaginatedTable
            colSpan={7}
            initialPageSize={20}
            emptyState="No stock items match this filter yet. Run “Sync from SQL” to refresh master data."
            head={
              <tr className="bg-muted text-left text-[12px] uppercase tracking-[0.04em] text-muted-foreground">
                <th className="px-4 py-3 font-semibold">Code</th>
                <th className="px-4 py-3 font-semibold">Description</th>
                <th className="px-4 py-3 font-semibold">UOM</th>
                <th className="px-4 py-3 font-semibold">Tax code</th>
                <th className="px-4 py-3 font-semibold">Sales account</th>
                <th className="px-4 py-3 font-semibold">Purchase account</th>
                <th className="px-4 py-3 font-semibold">Last synced</th>
              </tr>
            }
            rows={stockItems.map((item) => (
              <tr key={item.id} className="border-t border-border hover:bg-muted/50">
                <td className="px-4 py-3 font-medium tabular-nums text-foreground">
                  {item.code}
                </td>
                <td className="px-4 py-3 text-foreground">{item.description || "—"}</td>
                <td className="px-4 py-3 text-foreground">{item.uom || "—"}</td>
                <td className="px-4 py-3 text-foreground">{item.taxCode || "—"}</td>
                <td className="px-4 py-3 text-foreground">{item.salesAccount || "—"}</td>
                <td className="px-4 py-3 text-foreground">{item.purchaseAccount || "—"}</td>
                <td className="px-4 py-3 tabular-nums text-muted-foreground">
                  {formatDateTime(item.lastSyncedAt)}
                </td>
              </tr>
            ))}
          />
        ) : null}
        {source === "tax" ? (
          <PaginatedTable
            colSpan={4}
            initialPageSize={20}
            emptyState="No tax codes match this filter yet. Run “Sync from SQL” to refresh master data."
            head={
              <tr className="bg-muted text-left text-[12px] uppercase tracking-[0.04em] text-muted-foreground">
                <th className="px-4 py-3 font-semibold">Code</th>
                <th className="px-4 py-3 font-semibold">Description</th>
                <th className="px-4 py-3 font-semibold">Rate</th>
                <th className="px-4 py-3 font-semibold">Last synced</th>
              </tr>
            }
            rows={taxCodes.map((item) => (
              <tr key={item.id} className="border-t border-border hover:bg-muted/50">
                <td className="px-4 py-3 font-medium tabular-nums text-foreground">
                  {item.code}
                </td>
                <td className="px-4 py-3 text-foreground">{item.description || "—"}</td>
                <td className="px-4 py-3 text-foreground">{item.rateText || "—"}</td>
                <td className="px-4 py-3 tabular-nums text-muted-foreground">
                  {formatDateTime(item.lastSyncedAt)}
                </td>
              </tr>
            ))}
          />
        ) : null}
        {source === "terms" ? (
          <PaginatedTable
            colSpan={3}
            initialPageSize={20}
            emptyState="No payment terms match this filter yet. Run “Sync from SQL” to refresh master data."
            head={
              <tr className="bg-muted text-left text-[12px] uppercase tracking-[0.04em] text-muted-foreground">
                <th className="px-4 py-3 font-semibold">Code</th>
                <th className="px-4 py-3 font-semibold">Description</th>
                <th className="px-4 py-3 font-semibold">Last synced</th>
              </tr>
            }
            rows={terms.map((item) => (
              <tr key={item.id} className="border-t border-border hover:bg-muted/50">
                <td className="px-4 py-3 font-medium tabular-nums text-foreground">
                  {item.code}
                </td>
                <td className="px-4 py-3 text-foreground">{item.description || "—"}</td>
                <td className="px-4 py-3 tabular-nums text-muted-foreground">
                  {formatDateTime(item.lastSyncedAt)}
                </td>
              </tr>
            ))}
          />
        ) : null}
      </section>
    </div>
  );
}
