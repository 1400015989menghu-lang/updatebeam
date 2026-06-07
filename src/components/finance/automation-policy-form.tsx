"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";

type AutomationPolicyFormProps = {
  workspaceSlug: string;
  canManage: boolean;
  policy: {
    normalRequiresAccountantConfirmation: boolean;
    highRiskRequiresConfirmation: boolean;
    highRiskConfirmationMode: "ACCOUNTANT_ONLY" | "ACCOUNTANT_OR_CUSTOMER";
    highAmountThreshold: string;
    lowConfidenceThreshold: number;
    duplicateCheckEnabled: boolean;
    missingMappingBlocksAutoSync: boolean;
  };
};

const fieldClass =
  "h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20 disabled:bg-muted disabled:text-muted-foreground";
const labelClass =
  "block text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground";

const HIGH_RISK_TRIGGERS = [
  "Amount at or above the high-amount threshold",
  "AI confidence below the low-confidence threshold",
  "Flagged by the duplicate-document check",
  "Missing item, account, or tax mapping",
  "AI returned a risk flag or could not match a unique contact",
];

export function FinanceAutomationPolicyForm({
  workspaceSlug,
  canManage,
  policy,
}: AutomationPolicyFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [form, setForm] = useState(policy);

  const normalPolicySummary = form.normalRequiresAccountantConfirmation
    ? "Normal documents that match the rules wait for an accountant to confirm before syncing to SQL."
    : "Normal documents that match the rules sync to SQL automatically.";
  const highRiskPolicySummary = !form.highRiskRequiresConfirmation
    ? "High-risk, high-amount, low-confidence, and suspected-duplicate documents also sync to SQL automatically."
    : form.highRiskConfirmationMode === "ACCOUNTANT_ONLY"
      ? "High-risk documents must be confirmed by an accountant before they sync to SQL."
      : "High-risk documents must be confirmed by an accountant or the customer before they sync to SQL.";

  function savePolicy() {
    setError(null);
    setSuccess(null);

    startTransition(async () => {
      const response = await fetch(
        `/api/workspaces/${encodeURIComponent(workspaceSlug)}/finance/automation-policy`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...form,
            highAmountThreshold: Number(form.highAmountThreshold),
          }),
        },
      );
      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(
          typeof payload.error === "string"
            ? payload.error
            : "Failed to save automation policy.",
        );
        return;
      }

      setSuccess("Automation policy saved.");
      router.refresh();
    });
  }

  return (
    <section
      id="finance-policy-settings"
      className="overflow-hidden rounded-lg border border-border bg-card shadow-sm"
    >
      <div className="border-b border-border px-5 py-3">
        <h2 className="text-sm font-semibold text-foreground">
          Automation policy
        </h2>
      </div>

      <div className="space-y-5 p-5">
        <p className="max-w-3xl text-[13px] leading-6 text-muted-foreground">
          Decide when normal documents can sync automatically and when high-risk
          documents must be confirmed by an accountant or customer before posting
          to SQL.
        </p>

        {/* Policy preview + trigger reference */}
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-md border border-border bg-muted/40 p-4">
            <div className={labelClass}>Current policy</div>
            <div className="mt-2.5 space-y-2 text-sm text-foreground">
              <p>{normalPolicySummary}</p>
              <p>{highRiskPolicySummary}</p>
              <p className="text-muted-foreground">
                High-amount threshold{" "}
                <span className="font-semibold tabular-nums text-foreground">
                  RM {form.highAmountThreshold || "5000"}
                </span>{" "}
                · Low-confidence threshold{" "}
                <span className="font-semibold tabular-nums text-foreground">
                  {form.lowConfidenceThreshold.toFixed(2)}
                </span>
                .
              </p>
            </div>
          </div>
          <div className="rounded-md border border-border bg-muted/40 p-4">
            <div className={labelClass}>What counts as high risk</div>
            <ul className="mt-2.5 space-y-1.5 text-sm text-foreground">
              {HIGH_RISK_TRIGGERS.map((trigger) => (
                <li key={trigger} className="flex gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 flex-none rounded-full bg-primary" />
                  <span>{trigger}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Thresholds */}
        <div className="grid gap-4 md:grid-cols-2">
          <label className="space-y-1.5">
            <span className={labelClass}>High-amount threshold (RM)</span>
            <input
              inputMode="decimal"
              value={form.highAmountThreshold}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  highAmountThreshold: event.target.value,
                }))
              }
              disabled={!canManage || isPending}
              placeholder="5000"
              className={`${fieldClass} tabular-nums`}
            />
            <span className="block text-[12px] text-muted-foreground">
              Documents at or above this amount get extra checks before syncing.
            </span>
          </label>

          <label className="space-y-1.5">
            <span className={labelClass}>Low-confidence threshold</span>
            <input
              type="number"
              min="0"
              max="1"
              step="0.01"
              value={form.lowConfidenceThreshold}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  lowConfidenceThreshold: Number(event.target.value),
                }))
              }
              disabled={!canManage || isPending}
              placeholder="0.75"
              className={`${fieldClass} tabular-nums`}
            />
            <span className="block text-[12px] text-muted-foreground">
              Readings below this confidence level are sent for review.
            </span>
          </label>
        </div>

        {/* Confirmation toggles */}
        <div className="overflow-hidden rounded-md border border-border">
          <label className="flex items-start justify-between gap-4 border-b border-border px-4 py-3.5">
            <span className="text-sm">
              <span className="font-medium text-foreground">
                Normal documents require accountant confirmation
              </span>
              <span className="mt-0.5 block text-[12px] text-muted-foreground">
                When on, even routine documents wait for an accountant before
                syncing.
              </span>
            </span>
            <input
              type="checkbox"
              checked={form.normalRequiresAccountantConfirmation}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  normalRequiresAccountantConfirmation: event.target.checked,
                }))
              }
              disabled={!canManage || isPending}
              className="mt-0.5 size-4 flex-none rounded border border-input accent-primary"
            />
          </label>

          <label className="flex items-start justify-between gap-4 border-b border-border px-4 py-3.5">
            <span className="text-sm">
              <span className="font-medium text-foreground">
                High-risk documents require confirmation
              </span>
              <span className="mt-0.5 block text-[12px] text-muted-foreground">
                When on, high-risk documents must be confirmed before they sync.
              </span>
            </span>
            <input
              type="checkbox"
              checked={form.highRiskRequiresConfirmation}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  highRiskRequiresConfirmation: event.target.checked,
                }))
              }
              disabled={!canManage || isPending}
              className="mt-0.5 size-4 flex-none rounded border border-input accent-primary"
            />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border px-4 py-3.5">
            <span className="text-sm">
              <span className="font-medium text-foreground">
                High-risk confirmation mode
              </span>
              <span className="mt-0.5 block text-[12px] text-muted-foreground">
                Who is allowed to confirm a high-risk document.
              </span>
            </span>
            <select
              value={form.highRiskConfirmationMode}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  highRiskConfirmationMode: event.target.value as
                    | "ACCOUNTANT_ONLY"
                    | "ACCOUNTANT_OR_CUSTOMER",
                }))
              }
              disabled={
                !canManage || isPending || !form.highRiskRequiresConfirmation
              }
              className={`${fieldClass} w-56`}
            >
              <option value="ACCOUNTANT_ONLY">Accountant only</option>
              <option value="ACCOUNTANT_OR_CUSTOMER">
                Accountant or customer
              </option>
            </select>
          </div>

          <label className="flex items-start justify-between gap-4 border-b border-border px-4 py-3.5">
            <span className="text-sm">
              <span className="font-medium text-foreground">
                Duplicate-document check
              </span>
              <span className="mt-0.5 block text-[12px] text-muted-foreground">
                Flags documents that look like ones already recorded.
              </span>
            </span>
            <input
              type="checkbox"
              checked={form.duplicateCheckEnabled}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  duplicateCheckEnabled: event.target.checked,
                }))
              }
              disabled={!canManage || isPending}
              className="mt-0.5 size-4 flex-none rounded border border-input accent-primary"
            />
          </label>

          <label className="flex items-start justify-between gap-4 px-4 py-3.5">
            <span className="text-sm">
              <span className="font-medium text-foreground">
                Missing mapping blocks auto-sync
              </span>
              <span className="mt-0.5 block text-[12px] text-muted-foreground">
                Stops auto-sync when a document is missing required master-data
                mapping.
              </span>
            </span>
            <input
              type="checkbox"
              checked={form.missingMappingBlocksAutoSync}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  missingMappingBlocksAutoSync: event.target.checked,
                }))
              }
              disabled={!canManage || isPending}
              className="mt-0.5 size-4 flex-none rounded border border-input accent-primary"
            />
          </label>
        </div>

        {!canManage ? (
          <p className="rounded-md border border-warn/40 bg-warn-soft px-3 py-2 text-sm text-warn">
            Only workspace owners or admins can change the automation policy.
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

        <div className="flex gap-2">
          <Button
            type="button"
            onClick={savePolicy}
            disabled={!canManage || isPending}
          >
            {isPending ? "Saving…" : "Save automation policy"}
          </Button>
        </div>
      </div>
    </section>
  );
}
