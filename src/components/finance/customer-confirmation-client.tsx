"use client";

import { type ReactNode, useState } from "react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

type CustomerConfirmationClientProps = {
  token: string;
  preview:
    | {
        workspaceName: string;
        sourceFileName: string;
        documentType: string;
        docNo: string | null;
        docDate: string | null;
        description: string | null;
        currencyCode: string | null;
        totalAmount: string | null;
        counterpartyName: string | null;
        counterpartyCode: string | null;
        status: string;
        riskLevel: string | null;
        syncDecision: string | null;
        confidenceScore: number | null;
        riskReasons: string[];
        lineItems: Array<{
          seq: number;
          itemCode: string | null;
          description: string | null;
          qty: string | null;
          unitPrice: string | null;
          amount: string | null;
          taxCode: string | null;
        }>;
      }
    | null;
  taskStatus: string | null;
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

function typeLabel(value: string | null | undefined) {
  return value === "PURCHASE_INVOICE" ? "purchase invoice" : "sales invoice";
}

function formatAmount(currency: string | null, amount: string | null) {
  if (!amount) {
    return "—";
  }
  const parsed = Number(amount);
  const display = Number.isFinite(parsed)
    ? parsed.toLocaleString("en-MY", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    : amount;
  return `${currency || "RM"} ${display}`;
}

function riskLevelMeta(value: string | null | undefined): {
  label: string;
  tone: BadgeTone;
} {
  if (value && value.toUpperCase().includes("HIGH")) {
    return { label: "High risk", tone: "warn" };
  }
  return { label: "Normal", tone: "ok" };
}

function confirmationStatusMeta(value: string | null | undefined): {
  label: string;
  tone: BadgeTone;
} {
  switch (value) {
    case "PENDING":
      return { label: "Awaiting your confirmation", tone: "info" };
    case "APPROVED":
      return { label: "Confirmed", tone: "ok" };
    case "REJECTED":
      return { label: "Reported", tone: "warn" };
    default:
      return { label: "Closed", tone: "soft" };
  }
}

export function CustomerConfirmationClient({
  token,
  preview,
  taskStatus,
}: CustomerConfirmationClientProps) {
  const [comment, setComment] = useState("");
  const [status, setStatus] = useState<
    "idle" | "loading" | "approved" | "rejected" | "error"
  >("idle");
  const [message, setMessage] = useState("");

  async function submit(decision: "APPROVE" | "REJECT") {
    setStatus("loading");
    setMessage("");

    try {
      const response = await fetch(
        "/api/public/finance/customer-confirmation",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            token,
            decision,
            comment,
          }),
        },
      );
      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          typeof payload.error === "string"
            ? payload.error
            : "We could not record your response. Please try again.",
        );
      }

      if (payload.alreadyProcessed) {
        setStatus(
          payload.status === "APPROVED"
            ? "approved"
            : payload.status === "REJECTED"
              ? "rejected"
              : "idle",
        );
        setMessage(
          payload.status === "APPROVED"
            ? "This request has already been confirmed. No further action is needed."
            : "This request has already been closed. No further action is needed.",
        );
        return;
      }

      if (decision === "APPROVE") {
        setStatus("approved");
        setMessage(
          payload.syncError
            ? "Thank you — your confirmation was recorded. The finance team has been notified to complete processing."
            : "Thank you — your confirmation was recorded and the document has been processed.",
        );
      } else {
        setStatus("rejected");
        setMessage(
          "Thanks for letting us know. The finance team will review this document and follow up with you.",
        );
      }
    } catch (error) {
      setStatus("error");
      setMessage(
        error instanceof Error
          ? error.message
          : "We could not record your response. Please try again.",
      );
    }
  }

  if (!preview) {
    return (
      <div className="w-full max-w-xl">
        <div className="mb-4 flex items-center justify-center gap-2.5">
          <span className="grid h-8 w-8 place-items-center rounded-md bg-primary text-[13px] font-bold text-primary-foreground">
            UB
          </span>
          <span className="text-base font-semibold text-foreground">
            UpdateBeam
          </span>
        </div>
        <div className="rounded-lg border border-border bg-card p-8 text-center shadow-sm">
          <Badge tone="danger">Link not valid</Badge>
          <h1 className="mt-4 text-xl font-semibold tracking-tight text-foreground">
            Confirmation request not found
          </h1>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">
            This confirmation link is no longer valid or has expired. Please use
            the latest link you received, or contact the finance team to request
            a new confirmation email.
          </p>
        </div>
      </div>
    );
  }

  const locked =
    taskStatus !== "PENDING" || status === "approved" || status === "rejected";
  const counterpartyLabel =
    preview.documentType === "PURCHASE_INVOICE" ? "Supplier" : "Issued to";
  const issuer = preview.workspaceName;
  const counterparty =
    preview.counterpartyCode && preview.counterpartyName
      ? `${preview.counterpartyCode} — ${preview.counterpartyName}`
      : preview.counterpartyName || "—";
  const statusMeta = confirmationStatusMeta(taskStatus);
  const risk = riskLevelMeta(preview.riskLevel);

  const summaryRows = [
    { label: "Issued by", value: issuer },
    { label: counterpartyLabel, value: counterparty },
    { label: "Document type", value: typeLabel(preview.documentType) },
    { label: "Doc no", value: preview.docNo || preview.sourceFileName },
    { label: "Doc date", value: preview.docDate || "—" },
    { label: "Currency", value: preview.currencyCode || "RM" },
  ];

  return (
    <div className="w-full max-w-xl">
      {/* Brand */}
      <div className="mb-4 flex items-center justify-center gap-2.5">
        <span className="grid h-8 w-8 place-items-center rounded-md bg-primary text-[13px] font-bold text-primary-foreground">
          UB
        </span>
        <span className="text-base font-semibold text-foreground">
          UpdateBeam
        </span>
      </div>

      <div className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
        {/* Head */}
        <div className="border-b border-border px-6 py-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-foreground">
                Please confirm this {typeLabel(preview.documentType)}
              </h1>
              <p className="mt-1 text-[13px] text-muted-foreground">
                Issued to you by {issuer}. Review the details below and confirm
                they are correct.
              </p>
            </div>
            <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
          </div>
        </div>

        <div className="space-y-6 px-6 py-5">
          {/* Summary */}
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
            {summaryRows.map((row) => (
              <div key={row.label}>
                <dt className="text-[11px] font-semibold uppercase tracking-[0.04em] text-muted-foreground">
                  {row.label}
                </dt>
                <dd className="mt-0.5 text-sm font-semibold text-foreground">
                  {row.value}
                </dd>
              </div>
            ))}
          </dl>

          {/* Line items */}
          <div className="overflow-hidden rounded-md border border-border">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-muted text-left text-[12px] uppercase tracking-[0.04em] text-muted-foreground">
                  <th className="px-4 py-2.5 font-semibold">Description</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Qty</th>
                  <th className="px-4 py-2.5 text-right font-semibold">
                    Amount
                  </th>
                </tr>
              </thead>
              <tbody>
                {preview.lineItems.length ? (
                  preview.lineItems.map((line) => (
                    <tr
                      key={line.seq}
                      className="border-t border-border align-top"
                    >
                      <td className="px-4 py-3 text-foreground">
                        {line.description ||
                          line.itemCode ||
                          `Line ${line.seq}`}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-muted-foreground">
                        {line.qty || "—"}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-foreground">
                        {line.amount
                          ? formatAmount(preview.currencyCode, line.amount)
                          : "—"}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr className="border-t border-border">
                    <td
                      colSpan={3}
                      className="px-4 py-6 text-center text-sm text-muted-foreground"
                    >
                      No line items are listed on this document.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Total */}
          <div className="flex items-baseline justify-between border-t border-border pt-4">
            <span className="text-[12px] font-semibold uppercase tracking-[0.04em] text-muted-foreground">
              Total amount
            </span>
            <span className="text-2xl font-bold tabular-nums text-primary">
              {formatAmount(preview.currencyCode, preview.totalAmount)}
            </span>
          </div>

          {/* Summary note */}
          {preview.description ? (
            <div className="rounded-md border border-border bg-muted/40 p-4">
              <div className="text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">
                Summary
              </div>
              <p className="mt-1.5 text-sm leading-6 text-foreground">
                {preview.description}
              </p>
            </div>
          ) : null}

          {/* Things to check */}
          {preview.riskReasons.length || risk.label === "High risk" ? (
            <div className="rounded-md border border-warn/40 bg-warn-soft p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="text-[12px] font-semibold uppercase tracking-[0.03em] text-warn">
                  Please double-check
                </div>
                <Badge tone={risk.tone}>{risk.label}</Badge>
              </div>
              {preview.riskReasons.length ? (
                <ul className="mt-2 space-y-1 text-sm text-warn">
                  {preview.riskReasons.map((reason) => (
                    <li key={reason} className="flex gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 flex-none rounded-full bg-current" />
                      <span>{reason}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-warn">
                  This document was flagged for an extra check before it is
                  finalised.
                </p>
              )}
            </div>
          ) : null}

          {/* Comment + actions */}
          <div className="space-y-3 rounded-md border border-border bg-muted/40 p-4">
            <label className="block text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">
              Comment (optional)
            </label>
            <Textarea
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              disabled={locked || status === "loading"}
              placeholder="Add a note for the finance team if anything looks off."
              className="min-h-24 rounded-md border-input bg-card text-sm"
            />
            <p className="text-[12px] text-muted-foreground">
              If anything looks wrong, choose “Report a problem” and the finance
              team will follow up.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                onClick={() => submit("APPROVE")}
                disabled={locked || status === "loading"}
              >
                {status === "loading" ? "Submitting…" : "Confirm as correct"}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => submit("REJECT")}
                disabled={locked || status === "loading"}
              >
                Report a problem
              </Button>
            </div>
          </div>

          {message ? (
            <div
              className={`rounded-md border px-3 py-2 text-sm ${
                status === "approved"
                  ? "border-ok/40 bg-ok-soft text-ok"
                  : status === "rejected"
                    ? "border-warn/40 bg-warn-soft text-warn"
                    : "border-danger/40 bg-danger-soft text-danger"
              }`}
            >
              {message}
            </div>
          ) : null}
        </div>
      </div>

      <p className="mt-4 text-center text-[12px] leading-5 text-muted-foreground">
        This is a secure confirmation link from UpdateBeam on behalf of {issuer}.
      </p>
    </div>
  );
}
