import Link from "next/link";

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

type ContactFormProps = {
  contact: {
    code: string;
    name: string;
    contactType: string;
    taxNo: string | null;
    email: string | null;
    phone: string | null;
    currencyCode: string | null;
    addressLine1: string | null;
    addressLine2: string | null;
    city: string | null;
    state: string | null;
    postcode: string | null;
    country: string | null;
    paymentTermCode: string | null;
    remark: string | null;
    sqlObjectType: string | null;
    syncStatus: string | null;
    rawPayload: string | null;
    lastSyncedAt: Date | null;
    active: boolean;
  };
  hasOppositeRole: boolean;
  returnTo?: string | null;
  returnLabel?: string | null;
};

function Badge({
  tone,
  children,
  dot = false,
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

function formatDateTime(value: Date | null | undefined) {
  return value ? value.toISOString().slice(0, 16).replace("T", " ") : "—";
}

export function ContactForm({
  contact,
  hasOppositeRole,
  returnTo,
  returnLabel,
}: ContactFormProps) {
  const syncMeta = contact.syncStatus
    ? SYNC_STATUS_META[contact.syncStatus] || {
        label: contact.syncStatus,
        tone: "soft" as BadgeTone,
      }
    : { label: "Not synced", tone: "soft" as BadgeTone };
  const roleLabel = ROLE_LABEL[contact.contactType] || contact.contactType;
  const address =
    [
      contact.addressLine1,
      contact.addressLine2,
      [contact.postcode, contact.city].filter(Boolean).join(" "),
      contact.state,
      contact.country,
    ]
      .filter(Boolean)
      .join(", ") || "No address on file";

  const fields: { label: string; value: string }[] = [
    { label: "Code", value: contact.code },
    { label: "Name", value: contact.name },
    { label: "Role", value: roleLabel },
    { label: "Tax no", value: contact.taxNo || "—" },
    { label: "Email", value: contact.email || "—" },
    { label: "Phone", value: contact.phone || "—" },
    {
      label: "Currency",
      value: contact.currencyCode ? `${contact.currencyCode}` : "—",
    },
    { label: "Payment term", value: contact.paymentTermCode || "—" },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[12px] font-medium text-muted-foreground">
              Master data · {roleLabel}
            </p>
            <h1 className="mt-1 truncate text-2xl font-semibold tracking-tight text-foreground">
              {contact.name}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="text-sm tabular-nums text-muted-foreground">
                {contact.code}
              </span>
              <Badge tone="info">{roleLabel}</Badge>
              <Badge tone={syncMeta.tone} dot>
                {syncMeta.label}
              </Badge>
              <Badge tone={contact.active ? "ok" : "soft"} dot={contact.active}>
                {contact.active ? "Active" : "Inactive"}
              </Badge>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {returnTo ? (
              <Link
                href={returnTo}
                className="inline-flex h-9 items-center rounded-md border border-warn/40 bg-warn-soft px-3 text-[13px] font-medium text-warn transition hover:bg-warn-soft/70"
              >
                {returnLabel || "Back"}
              </Link>
            ) : null}
          </div>
        </div>
      </section>

      <div className="grid gap-5 xl:grid-cols-[1fr_320px]">
        {/* MAIN */}
        <div className="space-y-5">
          <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-foreground">
              Contact details
            </h2>
            <dl className="mt-4 grid gap-x-8 gap-y-4 sm:grid-cols-2">
              {fields.map((field) => (
                <div key={field.label} className="space-y-1">
                  <dt className="text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">
                    {field.label}
                  </dt>
                  <dd className="text-sm text-foreground">{field.value}</dd>
                </div>
              ))}
              <div className="space-y-1 sm:col-span-2">
                <dt className="text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">
                  Address
                </dt>
                <dd className="text-sm text-foreground">{address}</dd>
              </div>
              {contact.remark ? (
                <div className="space-y-1 sm:col-span-2">
                  <dt className="text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">
                    Remark
                  </dt>
                  <dd className="text-sm text-foreground">{contact.remark}</dd>
                </div>
              ) : null}
            </dl>
          </section>
        </div>

        {/* SIDE */}
        <div className="space-y-5">
          <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-foreground">Sync</h2>
            <dl className="mt-3 space-y-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Sync status</dt>
                <dd>
                  <Badge tone={syncMeta.tone} dot>
                    {syncMeta.label}
                  </Badge>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">SQL object</dt>
                <dd className="font-medium text-foreground">
                  {contact.sqlObjectType || "—"}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Last synced</dt>
                <dd className="font-medium tabular-nums text-foreground">
                  {formatDateTime(contact.lastSyncedAt)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Source</dt>
                <dd className="font-medium text-foreground">
                  SQL accounting system
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Dual role</dt>
                <dd className="font-medium text-foreground">
                  {hasOppositeRole
                    ? "Also exists in the opposite role"
                    : "Single role"}
                </dd>
              </div>
            </dl>
            <p className="mt-3 border-t border-border pt-3 text-[12.5px] leading-relaxed text-muted-foreground">
              This record is read-only and managed in the accounting system.
              Edits made there flow back on the next sync.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
