"use client";

import { useRouter } from "next/navigation";
import { type ReactNode, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";

import { MasterSyncButton } from "@/components/finance/master-sync-button";
import {
  financeSqlModeLabel,
  type FinanceSqlMode,
} from "@/lib/finance/sql-mode";

type SqlSettingsFormProps = {
  workspaceSlug: string;
  canManage: boolean;
  financeSettings: {
    syncEnabled: boolean;
    syncIntervalMinutes: number;
    hasCredentials: boolean;
    lastVerifiedAt: string;
    lastVerifiedStatus: string;
    lastVerificationError: string;
    lastSyncStartedAt: string;
    lastSyncFinishedAt: string;
    lastSyncStatus: string;
    lastSyncError: string;
    companyName: string;
    companyTaxNo: string;
    sqlMode: FinanceSqlMode;
    accessKeyPreview: string;
  };
};

type BadgeTone = "soft" | "info" | "warn" | "ok" | "danger" | "accent";

const BADGE_TONE_CLASS: Record<BadgeTone, string> = {
  soft: "bg-secondary text-muted-foreground",
  info: "bg-info-soft text-info",
  warn: "bg-warn-soft text-warn",
  ok: "bg-ok-soft text-ok",
  danger: "bg-danger-soft text-danger",
  accent: "bg-accent text-accent-foreground",
};

function Badge({
  tone = "soft",
  children,
}: {
  tone?: BadgeTone;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${BADGE_TONE_CLASS[tone]}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {children}
    </span>
  );
}

function formatDate(value: string) {
  return value ? value.slice(0, 16).replace("T", " ") : "Not yet";
}

function verificationMeta(status: string, hasCredentials: boolean): {
  label: string;
  tone: BadgeTone;
} {
  const normalized = (status || "").toUpperCase();
  if (normalized === "SUCCEEDED" || normalized === "VERIFIED" || normalized === "OK") {
    return { label: "Verified", tone: "ok" };
  }
  if (normalized === "FAILED" || normalized === "ERROR") {
    return { label: "Verification failed", tone: "danger" };
  }
  if (!hasCredentials) {
    return { label: "Not connected", tone: "soft" };
  }
  return { label: "Pending verification", tone: "warn" };
}

function syncStatusMeta(status: string): { label: string; tone: BadgeTone } {
  switch ((status || "").toUpperCase()) {
    case "SUCCEEDED":
      return { label: "Succeeded", tone: "ok" };
    case "RUNNING":
      return { label: "Running", tone: "info" };
    case "FAILED":
      return { label: "Failed", tone: "danger" };
    case "QUEUED":
      return { label: "Queued", tone: "soft" };
    case "CANCELED":
      return { label: "Canceled", tone: "soft" };
    default:
      return { label: "Not run yet", tone: "soft" };
  }
}

const fieldClass =
  "h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20 disabled:bg-muted disabled:text-muted-foreground";
const labelClass =
  "block text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground";

export function FinanceSqlSettingsForm({
  workspaceSlug,
  canManage,
  financeSettings,
}: SqlSettingsFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [accessKey, setAccessKey] = useState("");
  const [secretKey, setSecretKey] = useState("");
  const [syncEnabled, setSyncEnabled] = useState(financeSettings.syncEnabled);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  function saveSettings() {
    setError(null);
    setSuccess(null);

    startTransition(async () => {
      const response = await fetch(
        `/api/workspaces/${encodeURIComponent(workspaceSlug)}/finance/sql-settings`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            accessKey,
            secretKey,
            syncEnabled,
          }),
        },
      );
      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(
          typeof payload.error === "string"
            ? payload.error
            : "Failed to save SQL settings.",
        );
        return;
      }

      setAccessKey("");
      setSecretKey("");
      setSuccess("SQL connection verified and saved.");
      router.refresh();
    });
  }

  const verification = verificationMeta(
    financeSettings.lastVerifiedStatus,
    financeSettings.hasCredentials,
  );
  const lastSync = syncStatusMeta(financeSettings.lastSyncStatus);
  // Masked preview only — the backend already returns a masked string (e.g. "••••••••3F").
  // Never render the raw access key, secret, or any ciphertext.
  const maskedPreview = financeSettings.accessKeyPreview || null;

  return (
    <section
      id="finance-sql-settings"
      className="overflow-hidden rounded-lg border border-border bg-card shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3">
        <h2 className="text-sm font-semibold text-foreground">SQL connection</h2>
        <Badge tone={verification.tone}>{verification.label}</Badge>
      </div>

      <div className="space-y-5 p-5">
        <p className="max-w-3xl text-[13px] leading-6 text-muted-foreground">
          Each workspace keeps one secure SQL connection. The app verifies your
          credentials, then reuses the same connection for hourly master-data
          sync and manual refresh. Credentials are stored securely and never
          shown in full.
        </p>

        {/* Connection status summary */}
        <dl className="grid gap-px overflow-hidden rounded-md border border-border bg-border sm:grid-cols-2 lg:grid-cols-4">
          <div className="bg-card px-4 py-3">
            <dt className={labelClass}>Connection mode</dt>
            <dd className="mt-1 text-sm font-semibold text-foreground">
              {financeSqlModeLabel(financeSettings.sqlMode)}
            </dd>
          </div>
          <div className="bg-card px-4 py-3">
            <dt className={labelClass}>Stored credential</dt>
            <dd className="mt-1 flex items-center gap-2 text-sm font-semibold text-foreground">
              {maskedPreview ? (
                <>
                  <span className="tabular-nums">Access key {maskedPreview}</span>
                  <Badge tone="ok">Verified</Badge>
                </>
              ) : (
                <span className="text-muted-foreground">Not connected</span>
              )}
            </dd>
          </div>
          <div className="bg-card px-4 py-3">
            <dt className={labelClass}>Last verified</dt>
            <dd className="mt-1 text-sm font-semibold tabular-nums text-foreground">
              {formatDate(financeSettings.lastVerifiedAt)}
            </dd>
          </div>
          <div className="bg-card px-4 py-3">
            <dt className={labelClass}>SQL company</dt>
            <dd className="mt-1 text-sm font-semibold text-foreground">
              {financeSettings.companyName || "Not available"}
            </dd>
            <dd className="mt-0.5 text-[12px] text-muted-foreground">
              {financeSettings.companyTaxNo
                ? `Tax no ${financeSettings.companyTaxNo}`
                : "Tax no not cached"}
            </dd>
          </div>
        </dl>

        {/* Master-data sync controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-muted/40 px-4 py-3">
          <label className="flex items-center gap-3 text-sm font-medium text-foreground">
            <input
              type="checkbox"
              checked={syncEnabled}
              onChange={(event) => setSyncEnabled(event.target.checked)}
              disabled={!canManage || isPending}
              className="size-4 rounded border border-input accent-primary"
            />
            Enable hourly master-data sync
          </label>
          <div className="flex items-center gap-3">
            <span className="text-[12px] text-muted-foreground">
              Every {financeSettings.syncIntervalMinutes} min · Last sync{" "}
              {formatDate(financeSettings.lastSyncFinishedAt)}
            </span>
            <Badge tone={lastSync.tone}>{lastSync.label}</Badge>
            <MasterSyncButton
              workspaceSlug={workspaceSlug}
              disabled={!canManage || !financeSettings.hasCredentials}
            />
          </div>
        </div>

        {/* Credential update fields — write-only, never echo stored values */}
        <div className="grid gap-4 md:grid-cols-2">
          <label className="space-y-1.5">
            <span className={labelClass}>Access key</span>
            <input
              value={accessKey}
              onChange={(event) => setAccessKey(event.target.value)}
              disabled={!canManage || isPending}
              type="password"
              autoComplete="off"
              placeholder={
                financeSettings.hasCredentials
                  ? "Leave blank to keep the current key"
                  : "Paste the workspace SQL access key"
              }
              className={fieldClass}
            />
          </label>
          <label className="space-y-1.5">
            <span className={labelClass}>Secret key</span>
            <input
              value={secretKey}
              onChange={(event) => setSecretKey(event.target.value)}
              disabled={!canManage || isPending}
              type="password"
              autoComplete="off"
              placeholder={
                financeSettings.hasCredentials
                  ? "Leave blank to keep the current secret"
                  : "Paste the workspace SQL secret key"
              }
              className={fieldClass}
            />
          </label>
        </div>

        {financeSettings.sqlMode === "demo" ? (
          <p className="rounded-md border border-info/40 bg-info-soft px-3 py-2 text-sm text-info">
            This workspace uses demo credentials. Verification and confirmations
            run against demo responses and never write to a live SQL ledger.
          </p>
        ) : null}
        {financeSettings.sqlMode === "real" ? (
          <p className="rounded-md border border-accent-border bg-accent px-3 py-2 text-sm text-accent-foreground">
            This workspace uses live credentials. Customer confirmations,
            accountant confirmations, and sync actions post to the live SQL
            ledger.
          </p>
        ) : null}
        {financeSettings.lastVerificationError ? (
          <p className="rounded-md border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-danger">
            Last verification error: {financeSettings.lastVerificationError}
          </p>
        ) : null}
        {financeSettings.lastSyncError ? (
          <p className="rounded-md border border-warn/40 bg-warn-soft px-3 py-2 text-sm text-warn">
            Last sync error: {financeSettings.lastSyncError}
          </p>
        ) : null}
        {!canManage ? (
          <p className="rounded-md border border-warn/40 bg-warn-soft px-3 py-2 text-sm text-warn">
            Only workspace owners or admins can change the SQL connection.
          </p>
        ) : null}
        {error ? (
          <p className="rounded-md border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-danger">
            {error}
          </p>
        ) : null}
        {success ? (
          <p className="rounded-md border border-ok/40 bg-ok-soft px-3 py-2 text-sm text-ok">
            {success}
          </p>
        ) : null}

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            onClick={saveSettings}
            disabled={!canManage || isPending}
          >
            {isPending ? "Verifying…" : "Verify and save connection"}
          </Button>
        </div>
      </div>
    </section>
  );
}
