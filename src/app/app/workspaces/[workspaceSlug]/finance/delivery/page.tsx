import { notFound } from "next/navigation";

// DISABLED 2026-06-01 — internal reference page (System Blueprint / Delivery
// centre / Scenario playbooks). Not part of the end-user finance workflow, so
// it is turned off at the product level: the route now returns 404. The full
// original implementation is preserved (commented out) below and can be
// restored by uncommenting it and removing this stub.
export default function DisabledReferencePage() {
  notFound();
}

// ---------------- ORIGINAL IMPLEMENTATION (disabled, preserved) ----------------
// import { readFile } from "node:fs/promises";
// import path from "node:path";
//
// import Link from "next/link";
//
// import { getWorkspaceAutomationPolicy } from "@/lib/finance/automation-policy";
// import { prisma } from "@/lib/prisma";
// import { requireWorkspaceAccess } from "@/lib/workspaces";
//
// type JsonRecord = Record<string, unknown>;
//
// async function readJsonSafe(filePath: string): Promise<JsonRecord | null> {
//   try {
//     return JSON.parse(await readFile(filePath, "utf8")) as JsonRecord;
//   } catch {
//     return null;
//   }
// }
//
// async function readTextSafe(filePath: string): Promise<string | null> {
//   try {
//     return await readFile(filePath, "utf8");
//   } catch {
//     return null;
//   }
// }
//
// function toSummaryValue(record: JsonRecord | null, pathKeys: string[], fallback = "—") {
//   let current: unknown = record;
//   for (const key of pathKeys) {
//     if (!current || typeof current !== "object" || !(key in current)) {
//       return fallback;
//     }
//     current = (current as JsonRecord)[key];
//   }
//   if (current === null || current === undefined) {
//     return fallback;
//   }
//   return String(current);
// }
//
// function masterSyncStatusLabel(value: string | null | undefined) {
//   switch (value) {
//     case "RUNNING":
//       return "Syncing";
//     case "SUCCEEDED":
//       return "Synced";
//     case "FAILED":
//       return "Sync failed";
//     default:
//       return "Not run yet";
//   }
// }
//
// function normalPolicySummary(normalRequiresAccountantConfirmation: boolean) {
//   return normalRequiresAccountantConfirmation
//     ? "Standard documents require accountant confirmation before sync."
//     : "Standard documents sync automatically.";
// }
//
// function highRiskPolicySummary(input: {
//   highRiskRequiresConfirmation: boolean;
//   highRiskConfirmationMode: "ACCOUNTANT_ONLY" | "ACCOUNTANT_OR_CUSTOMER";
// }) {
//   if (!input.highRiskRequiresConfirmation) {
//     return "High-risk, high-amount and low-confidence documents sync automatically.";
//   }
//
//   return input.highRiskConfirmationMode === "ACCOUNTANT_ONLY"
//     ? "High-risk, high-amount and low-confidence documents require accountant confirmation."
//     : "High-risk, high-amount and low-confidence documents require accountant or customer confirmation.";
// }
//
// function formatDateTime(value: string | null | undefined) {
//   if (!value) {
//     return "—";
//   }
//
//   const date = new Date(value);
//   if (Number.isNaN(date.getTime())) {
//     return value;
//   }
//
//   const month = `${date.getMonth() + 1}`.padStart(2, "0");
//   const day = `${date.getDate()}`.padStart(2, "0");
//   const hours = `${date.getHours()}`.padStart(2, "0");
//   const minutes = `${date.getMinutes()}`.padStart(2, "0");
//   return `${month}-${day} ${hours}:${minutes}`;
// }
//
// function parseIsoDate(value: string | null | undefined) {
//   if (!value) {
//     return null;
//   }
//
//   const date = new Date(value);
//   return Number.isNaN(date.getTime()) ? null : date;
// }
//
// export default async function FinanceDeliveryCenterPage({
//   params,
// }: {
//   params: Promise<{ workspaceSlug: string }>;
// }) {
//   const { workspaceSlug } = await params;
//   const access = await requireWorkspaceAccess({
//     workspaceSlug,
//     callbackUrl: `/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance/delivery`,
//   });
//
//   const financeBase = `/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance`;
//   const settingsBase = `/app/workspaces/${encodeURIComponent(workspaceSlug)}/settings`;
//   const rootDir = process.cwd();
//   const outputDir = path.join(rootDir, "output", "finance-delivery-report");
//
//   const deliveryReportPath = path.join(outputDir, "DELIVERY_REPORT.md");
//   const deliverySummaryPath = path.join(outputDir, "report.json");
//   const scenarioReportPath = path.join(
//     rootDir,
//     "output",
//     "finance-scenario-acceptance",
//     "workspace-lmz28e4d.json",
//   );
//   const goLiveReportPath = path.join(rootDir, "output", "finance-go-live-check", "report.json");
//   const backendAuditPath = path.join(rootDir, "output", "finance-backend-audit", "report.json");
//   const resendLiveReportPath = path.join(
//     rootDir,
//     "output",
//     "finance-resend-live-send-smoke",
//     "report.json",
//   );
//
//   const [deliveryMarkdown, deliverySummary, scenarioReport, goLiveSummary, backendAudit, resendLiveReport, policy, workspace] =
//     await Promise.all([
//       readTextSafe(deliveryReportPath),
//       readJsonSafe(deliverySummaryPath),
//       readJsonSafe(scenarioReportPath),
//       readJsonSafe(goLiveReportPath),
//       readJsonSafe(backendAuditPath),
//       readJsonSafe(resendLiveReportPath),
//       getWorkspaceAutomationPolicy(access.workspaceId),
//       prisma.workspace.findUnique({
//         where: { id: access.workspaceId },
//         select: {
//           financeSqlConnection: {
//             select: {
//               syncEnabled: true,
//               lastSyncStatus: true,
//             },
//           },
//           financeMasterSyncRuns: {
//             orderBy: { startedAt: "desc" },
//             take: 1,
//             select: {
//               status: true,
//               customerCount: true,
//               supplierCount: true,
//               stockItemCount: true,
//               taxCount: true,
//               termsCount: true,
//               startedAt: true,
//             },
//           },
//           financeDocuments: {
//             select: {
//               documentType: true,
//               status: true,
//               header: {
//                 select: {
//                   riskLevel: true,
//                 },
//               },
//               approvals: {
//                 where: { approvalType: "CUSTOMER" },
//                 orderBy: { createdAt: "desc" },
//                 take: 1,
//                 select: {
//                   lastDeliveryStatus: true,
//                 },
//               },
//             },
//           },
//         },
//       }),
//     ]);
//
//   const goLivePassed = toSummaryValue(goLiveSummary, ["summary", "passedChecks"]);
//   const goLiveTotal = toSummaryValue(goLiveSummary, ["summary", "totalChecks"]);
//   const auditPassed = toSummaryValue(backendAudit, ["passedChecks"]);
//   const auditTotal = toSummaryValue(backendAudit, ["totalChecks"]);
//   const deliveryGeneratedAt = formatDateTime(toSummaryValue(deliverySummary, ["generatedAt"], ""));
//   const goLiveCheckedAt = formatDateTime(toSummaryValue(goLiveSummary, ["checkedAt"], ""));
//   const backendCheckedAt = formatDateTime(toSummaryValue(backendAudit, ["checkedAt"], ""));
//   const resendCheckedAt = formatDateTime(toSummaryValue(resendLiveReport, ["checkedAt"], ""));
//   const deliveryGeneratedDate = parseIsoDate(toSummaryValue(deliverySummary, ["generatedAt"], ""));
//   const goLiveCheckedDate = parseIsoDate(toSummaryValue(goLiveSummary, ["checkedAt"], ""));
//   const backendCheckedDate = parseIsoDate(toSummaryValue(backendAudit, ["checkedAt"], ""));
//   const resendCheckedDate = parseIsoDate(toSummaryValue(resendLiveReport, ["checkedAt"], ""));
//   const documents = workspace?.financeDocuments || [];
//   const latestMasterSync = workspace?.financeMasterSyncRuns[0] || null;
//   const sqlConnection = workspace?.financeSqlConnection || null;
//
//   const salesDocuments = documents.filter((item) => item.documentType === "SALES_RECEIVABLE");
//   const purchaseDocuments = documents.filter((item) => item.documentType === "PURCHASE_INVOICE");
//   const reviewStatuses = new Set([
//     "REQUIRES_BUSINESS_CONFIRMATION",
//     "PENDING_INTERNAL_REVIEW",
//     "PENDING_CUSTOMER_CONFIRMATION",
//     "APPROVED",
//   ]);
//
//   const salesPending = salesDocuments.filter((item) => reviewStatuses.has(item.status)).length;
//   const salesSynced = salesDocuments.filter((item) => item.status === "SYNCED").length;
//   const purchasePending = purchaseDocuments.filter((item) => reviewStatuses.has(item.status)).length;
//   const purchaseSynced = purchaseDocuments.filter((item) => item.status === "SYNCED").length;
//   const highRiskOpen = documents.filter(
//     (item) => item.header?.riskLevel === "HIGH_RISK" && reviewStatuses.has(item.status),
//   ).length;
//   const mailFailures = documents.filter(
//     (item) =>
//       item.status === "PENDING_CUSTOMER_CONFIRMATION" &&
//       item.approvals[0]?.lastDeliveryStatus === "FAILED",
//   ).length;
//   const syncFailures = documents.filter((item) => item.status === "SYNC_FAILED").length;
//
//   const now = new Date();
//   const staleThresholdMs = 24 * 60 * 60 * 1000;
//   const reportFreshnessWarnings: string[] = [];
//   if (!deliveryGeneratedDate || now.getTime() - deliveryGeneratedDate.getTime() > staleThresholdMs) {
//     reportFreshnessWarnings.push("The delivery report was not generated in the last 24 hours.");
//   }
//   if (!goLiveCheckedDate || now.getTime() - goLiveCheckedDate.getTime() > staleThresholdMs) {
//     reportFreshnessWarnings.push("The go-live configuration check was not run in the last 24 hours.");
//   }
//   if (!backendCheckedDate || now.getTime() - backendCheckedDate.getTime() > staleThresholdMs) {
//     reportFreshnessWarnings.push("The backend audit was not run in the last 24 hours.");
//   }
//   if (!resendCheckedDate || now.getTime() - resendCheckedDate.getTime() > staleThresholdMs) {
//     reportFreshnessWarnings.push("The live email delivery check was not run in the last 24 hours.");
//   }
//
//   const scenarioAcceptancePassed =
//     toSummaryValue(deliverySummary, ["overall", "scenarioAcceptance", "passedChecks"], "0") ===
//     toSummaryValue(deliverySummary, ["overall", "scenarioAcceptance", "totalChecks"], "-1");
//   const scenarioAcceptanceGeneratedAt = formatDateTime(
//     toSummaryValue(scenarioReport, ["generatedAt"], ""),
//   );
//   const backendAuditPassed = auditPassed === auditTotal;
//   const goLiveReady = goLivePassed === goLiveTotal;
//   const resendLiveOk = Boolean(resendLiveReport?.ok);
//   const reportAvailable = Boolean(deliveryMarkdown);
//   const criticalBlockers: string[] = [];
//
//   if (!sqlConnection?.syncEnabled) {
//     criticalBlockers.push("SQL connection is not enabled yet.");
//   }
//   if (!latestMasterSync || latestMasterSync.status !== "SUCCEEDED") {
//     criticalBlockers.push("The latest master data sync did not succeed.");
//   }
//   if (!scenarioAcceptancePassed) {
//     criticalBlockers.push("Sales, purchase and operations acceptance has not fully passed.");
//   }
//   if (!backendAuditPassed) {
//     criticalBlockers.push("The backend audit has not fully passed.");
//   }
//   if (!goLiveReady) {
//     criticalBlockers.push("The go-live configuration check has not fully passed.");
//   }
//   if (!resendLiveOk) {
//     criticalBlockers.push("The live email delivery check has not passed.");
//   }
//   criticalBlockers.push(...reportFreshnessWarnings);
//
//   const launchReady = criticalBlockers.length === 0;
//   const baseFoundationReady =
//     Boolean(sqlConnection?.syncEnabled) && latestMasterSync?.status === "SUCCEEDED";
//
//   type ToneKey = "ok" | "warn" | "danger" | "info" | "soft";
//   const toneBadge: Record<ToneKey, string> = {
//     ok: "bg-ok-soft text-ok",
//     warn: "bg-warn-soft text-warn",
//     danger: "bg-danger-soft text-danger",
//     info: "bg-info-soft text-info",
//     soft: "bg-secondary text-muted-foreground",
//   };
//
//   function StatusPill({ tone, children }: { tone: ToneKey; children: string }) {
//     return (
//       <span
//         className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${toneBadge[tone]}`}
//       >
//         <span className="h-1.5 w-1.5 rounded-full bg-current" />
//         {children}
//       </span>
//     );
//   }
//
//   // ----- KPI row -----
//   const kpis = [
//     { label: "Go-live decision", value: launchReady ? "Ready" : "Blocked", tone: launchReady ? "ok" : "danger" },
//     { label: "Open blockers", value: String(criticalBlockers.length), tone: criticalBlockers.length ? "warn" : "ok" },
//     { label: "High-risk awaiting", value: String(highRiskOpen), tone: highRiskOpen ? "warn" : "ok" },
//     { label: "Email failures", value: String(mailFailures), tone: mailFailures ? "danger" : "ok" },
//     { label: "Sync failures", value: String(syncFailures), tone: syncFailures ? "danger" : "ok" },
//   ] as const;
//
//   // ----- Launch gates -----
//   const launchGates = [
//     {
//       title: "SQL connection",
//       passed: Boolean(sqlConnection?.syncEnabled),
//       detail: sqlConnection?.syncEnabled ? "SQL sync is enabled." : "SQL sync is not enabled yet.",
//       href: `${settingsBase}#finance-sql-settings`,
//     },
//     {
//       title: "Master data sync",
//       passed: latestMasterSync?.status === "SUCCEEDED",
//       detail:
//         latestMasterSync?.status === "SUCCEEDED"
//           ? "The latest master data sync succeeded."
//           : "The latest master data sync did not succeed.",
//       href: `${financeBase}/contacts`,
//     },
//     {
//       title: "Scenario acceptance",
//       passed: scenarioAcceptancePassed,
//       detail: scenarioAcceptancePassed
//         ? "Sales, purchase and operations acceptance fully passed."
//         : "Some acceptance checks have not passed.",
//       href: `${financeBase}/scenarios/sales`,
//     },
//     {
//       title: "Backend audit",
//       passed: backendAuditPassed,
//       detail: backendAuditPassed ? "The backend audit fully passed." : "The backend audit still has open items.",
//       href: `${financeBase}/blueprint`,
//     },
//     {
//       title: "Go-live configuration",
//       passed: goLiveReady,
//       detail: goLiveReady ? "The go-live configuration check fully passed." : "The go-live configuration check still has failures.",
//       href: `${settingsBase}#finance-sql-settings`,
//     },
//     {
//       title: "Live email delivery",
//       passed: resendLiveOk,
//       detail: resendLiveOk ? "Live email delivery passed." : "Live email delivery has not passed.",
//       href: `${settingsBase}#finance-sql-settings`,
//     },
//     {
//       title: "Report freshness",
//       passed: reportFreshnessWarnings.length === 0,
//       detail:
//         reportFreshnessWarnings.length === 0
//           ? "All key reports were generated in the last 24 hours."
//           : "One or more key reports are older than 24 hours.",
//       href: `${financeBase}/blueprint`,
//     },
//   ];
//
//   // ----- Scenario readiness -----
//   const scenarios = [
//     {
//       title: "Sales — customer invoices",
//       ready: baseFoundationReady && backendAuditPassed && scenarioAcceptancePassed && resendLiveOk,
//       counts: `${salesPending} pending · ${salesSynced} synced`,
//       href: `${financeBase}/scenarios/sales`,
//     },
//     {
//       title: "Purchase — supplier invoices",
//       ready: baseFoundationReady && backendAuditPassed && scenarioAcceptancePassed,
//       counts: `${purchasePending} pending · ${purchaseSynced} synced`,
//       href: `${financeBase}/scenarios/purchase`,
//     },
//     {
//       title: "Operations — AI ops",
//       ready: backendAuditPassed && scenarioAcceptancePassed && goLiveReady && reportFreshnessWarnings.length === 0,
//       counts: `${highRiskOpen} high-risk · ${mailFailures} email fails · ${syncFailures} sync fails`,
//       href: `${financeBase}/scenarios/ai-ops`,
//     },
//   ];
//
//   // ----- Recommended next actions (live) -----
//   const nextActions: Array<{ title: string; detail: string; href: string; tone: ToneKey }> = [];
//
//   if (!sqlConnection?.syncEnabled) {
//     nextActions.push({
//       title: "Enable the SQL connection",
//       detail: "This workspace has not enabled SQL sync yet. Configure the connection in settings first.",
//       href: `${settingsBase}#finance-sql-settings`,
//       tone: "warn",
//     });
//   } else if (!latestMasterSync || latestMasterSync.status !== "SUCCEEDED") {
//     nextActions.push({
//       title: "Complete master data sync",
//       detail: "There is no successful master data sync yet. Confirm customers, suppliers, stock, tax and terms are loaded.",
//       href: `${financeBase}/contacts`,
//       tone: "warn",
//     });
//   }
//   if (mailFailures > 0) {
//     nextActions.push({
//       title: "Clear customer email failures",
//       detail: `${mailFailures} document(s) are stuck on failed customer notifications. Fix the email address or service first.`,
//       href: `${financeBase}/reviews?view=customer&delivery=failed`,
//       tone: "danger",
//     });
//   }
//   if (syncFailures > 0) {
//     nextActions.push({
//       title: "Resolve SQL sync failures",
//       detail: `${syncFailures} document(s) failed to sync. Review the error labels and retry.`,
//       href: `${financeBase}/sync-jobs?status=failed`,
//       tone: "danger",
//     });
//   }
//   if (highRiskOpen > 0) {
//     nextActions.push({
//       title: "Clear high-risk confirmations",
//       detail: `${highRiskOpen} high-risk document(s) are awaiting customer or accountant confirmation.`,
//       href: `${financeBase}/reviews?view=open&risk=high`,
//       tone: "warn",
//     });
//   }
//   if (salesPending + purchasePending > 0) {
//     nextActions.push({
//       title: "Progress pending documents",
//       detail: `${salesPending} sales and ${purchasePending} purchase document(s) are pending confirmation.`,
//       href: `${financeBase}/reviews?view=open`,
//       tone: "info",
//     });
//   }
//   if (!nextActions.length) {
//     nextActions.push({
//       title: "Operations are steady",
//       detail: "No high-priority bottlenecks detected. You can proceed with the launch review.",
//       href: `${financeBase}/reviews?view=open`,
//       tone: "ok",
//     });
//   }
//
//   // ----- Live runtime + report freshness -----
//   const runtime = [
//     {
//       label: "SQL connection",
//       value: sqlConnection?.syncEnabled ? "Enabled" : "Disabled",
//       detail: `Latest: ${masterSyncStatusLabel(sqlConnection?.lastSyncStatus || null)}`,
//     },
//     {
//       label: "Latest master data sync",
//       value: latestMasterSync ? masterSyncStatusLabel(latestMasterSync.status) : "Not run yet",
//       detail: latestMasterSync
//         ? `Customers ${latestMasterSync.customerCount} · Suppliers ${latestMasterSync.supplierCount} · Stock ${latestMasterSync.stockItemCount}`
//         : "No master data sync recorded yet.",
//     },
//     {
//       label: "Standard document policy",
//       value: policy.normalRequiresAccountantConfirmation ? "Accountant confirmation" : "Auto-sync",
//       detail: normalPolicySummary(policy.normalRequiresAccountantConfirmation),
//     },
//     {
//       label: "High-risk document policy",
//       value: policy.highRiskRequiresConfirmation ? "Confirmation required" : "Auto-sync",
//       detail: highRiskPolicySummary({
//         highRiskRequiresConfirmation: policy.highRiskRequiresConfirmation,
//         highRiskConfirmationMode: policy.highRiskConfirmationMode,
//       }),
//     },
//   ];
//
//   const reportFreshness = [
//     { label: "Delivery report", value: deliveryGeneratedAt },
//     { label: "Backend audit", value: backendCheckedAt },
//     { label: "Go-live check", value: goLiveCheckedAt },
//     { label: "Live email delivery", value: resendCheckedAt },
//   ];
//
//   return (
//     <div className="space-y-5">
//       {/* Action row */}
//       <div className="flex flex-wrap justify-end gap-2">
//         <Link
//           href={`${financeBase}#finance-process-overview`}
//           className="inline-flex h-9 items-center rounded-md border border-input bg-card px-3 text-[13px] font-medium text-foreground transition hover:bg-muted"
//         >
//           Back to launchpad
//         </Link>
//         <Link
//           href={`${financeBase}/blueprint`}
//           className="inline-flex h-9 items-center rounded-md border border-input bg-card px-3 text-[13px] font-medium text-foreground transition hover:bg-muted"
//         >
//           System blueprint
//         </Link>
//         <Link
//           href={`${financeBase}/ai`}
//           className="inline-flex h-9 items-center rounded-md bg-primary px-3 text-[13px] font-medium text-primary-foreground transition hover:bg-primary/90"
//         >
//           Open AI workbench
//         </Link>
//       </div>
//
//       {/* KPI row */}
//       <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
//         {kpis.map((kpi) => (
//           <div
//             key={kpi.label}
//             className="flex flex-col rounded-lg border border-border bg-card p-4 shadow-sm"
//           >
//             <div className="text-[12.5px] font-medium leading-snug text-muted-foreground">
//               {kpi.label}
//             </div>
//             <div className="mt-auto pt-2.5 text-[20px] font-semibold tabular-nums text-foreground">
//               {kpi.value}
//             </div>
//           </div>
//         ))}
//       </div>
//
//       {/* Launch verdict */}
//       <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
//         <div className="flex flex-wrap items-center justify-between gap-3">
//           <div>
//             <p className="text-[12px] font-medium text-muted-foreground">Launch verdict</p>
//             <h2 className="mt-1 text-lg font-semibold text-foreground">
//               {launchReady ? "Cleared to go live" : "Not ready to go live"}
//             </h2>
//           </div>
//           <StatusPill tone={launchReady ? "ok" : "danger"}>
//             {launchReady ? "Ready" : "Blocked"}
//           </StatusPill>
//         </div>
//         <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
//           {launchReady
//             ? "Key checks, scenario acceptance, the email path and master data sync all meet the go-live criteria."
//             : "There are open blockers. Clear the items below, then re-run the launch review."}
//         </p>
//         {criticalBlockers.length ? (
//           <ul className="mt-4 grid gap-2 md:grid-cols-2">
//             {criticalBlockers.map((item) => (
//               <li
//                 key={item}
//                 className="rounded-md border border-warn/40 bg-warn-soft px-3 py-2 text-sm text-warn"
//               >
//                 {item}
//               </li>
//             ))}
//           </ul>
//         ) : (
//           <div className="mt-4 rounded-md border border-ok/40 bg-ok-soft px-3 py-2 text-sm text-ok">
//             No blockers detected. You can proceed to the final launch review.
//           </div>
//         )}
//       </section>
//
//       {/* Split: gates + scenarios | next actions + runtime + freshness */}
//       <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
//         {/* LEFT */}
//         <div className="space-y-5">
//           {/* Launch gates */}
//           <section className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
//             <div className="border-b border-border px-5 py-3">
//               <h2 className="text-sm font-semibold text-foreground">Launch gates</h2>
//             </div>
//             <table className="w-full border-collapse text-sm">
//               <thead>
//                 <tr className="bg-muted text-left text-[12px] uppercase tracking-[0.04em] text-muted-foreground">
//                   <th className="px-5 py-2.5 font-semibold">Gate</th>
//                   <th className="px-3 py-2.5 font-semibold">Status</th>
//                   <th className="px-5 py-2.5" />
//                 </tr>
//               </thead>
//               <tbody>
//                 {launchGates.map((gate) => (
//                   <tr key={gate.title} className="border-t border-border hover:bg-muted/50">
//                     <td className="px-5 py-3">
//                       <div className="font-medium text-foreground">{gate.title}</div>
//                       <div className="mt-0.5 text-[12.5px] text-muted-foreground">{gate.detail}</div>
//                     </td>
//                     <td className="px-3 py-3">
//                       <StatusPill tone={gate.passed ? "ok" : "danger"}>
//                         {gate.passed ? "Pass" : "Fail"}
//                       </StatusPill>
//                     </td>
//                     <td className="px-5 py-3 text-right">
//                       <Link
//                         href={gate.href}
//                         className="text-[13px] font-medium text-primary hover:underline"
//                       >
//                         Open
//                       </Link>
//                     </td>
//                   </tr>
//                 ))}
//               </tbody>
//             </table>
//           </section>
//
//           {/* Scenario readiness */}
//           <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
//             <div className="flex items-center justify-between gap-3">
//               <h2 className="text-sm font-semibold text-foreground">Scenario readiness</h2>
//               <span className="text-[12px] text-muted-foreground">
//                 Last acceptance: {scenarioAcceptanceGeneratedAt}
//               </span>
//             </div>
//             <div className="mt-3 grid gap-3 sm:grid-cols-3">
//               {scenarios.map((scenario) => (
//                 <Link
//                   key={scenario.title}
//                   href={scenario.href}
//                   className="flex flex-col gap-3 rounded-md border border-border bg-muted/40 p-4 transition hover:border-accent-border hover:bg-card"
//                 >
//                   <div className="flex items-start justify-between gap-2">
//                     <div className="text-[13px] font-semibold text-foreground">
//                       {scenario.title}
//                     </div>
//                     <StatusPill tone={scenario.ready ? "ok" : "warn"}>
//                       {scenario.ready ? "Ready" : "Not ready"}
//                     </StatusPill>
//                   </div>
//                   <div className="mt-auto text-[12px] tabular-nums text-muted-foreground">
//                     {scenario.counts}
//                   </div>
//                 </Link>
//               ))}
//             </div>
//           </section>
//         </div>
//
//         {/* RIGHT */}
//         <div className="space-y-5">
//           {/* Recommended next actions */}
//           <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
//             <h2 className="text-sm font-semibold text-foreground">Recommended next actions</h2>
//             <div className="mt-3 space-y-2.5">
//               {nextActions.map((item) => (
//                 <Link
//                   key={item.title}
//                   href={item.href}
//                   className="block rounded-md border border-border bg-muted/40 px-3 py-2.5 transition hover:border-accent-border hover:bg-card"
//                 >
//                   <div className="flex items-center justify-between gap-2">
//                     <div className="text-[13px] font-semibold text-foreground">{item.title}</div>
//                     <StatusPill tone={item.tone}>
//                       {item.tone === "danger" ? "Urgent" : item.tone === "warn" ? "Action" : "Info"}
//                     </StatusPill>
//                   </div>
//                   <div className="mt-1 text-[12.5px] leading-5 text-muted-foreground">
//                     {item.detail}
//                   </div>
//                 </Link>
//               ))}
//             </div>
//           </section>
//
//           {/* Live runtime */}
//           <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
//             <h2 className="text-sm font-semibold text-foreground">Live runtime</h2>
//             <dl className="mt-3 space-y-3 text-sm">
//               {runtime.map((row) => (
//                 <div key={row.label}>
//                   <div className="flex items-center justify-between gap-3">
//                     <dt className="text-muted-foreground">{row.label}</dt>
//                     <dd className="font-medium text-foreground">{row.value}</dd>
//                   </div>
//                   <div className="mt-0.5 text-[12px] leading-5 text-muted-foreground">
//                     {row.detail}
//                   </div>
//                 </div>
//               ))}
//             </dl>
//             <Link
//               href={`${settingsBase}#finance-policy-settings`}
//               className="mt-3 inline-flex text-[13px] font-medium text-primary hover:underline"
//             >
//               Adjust policy
//             </Link>
//           </section>
//
//           {/* Report freshness + audit summary */}
//           <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
//             <div className="flex items-center justify-between gap-3">
//               <h2 className="text-sm font-semibold text-foreground">Report freshness</h2>
//               <StatusPill tone={reportAvailable ? "ok" : "warn"}>
//                 {reportAvailable ? "Available" : "Not generated"}
//               </StatusPill>
//             </div>
//             <dl className="mt-3 space-y-2 text-sm">
//               <div className="flex items-center justify-between gap-3">
//                 <dt className="text-muted-foreground">Backend audit</dt>
//                 <dd className="font-medium tabular-nums text-foreground">
//                   {auditPassed}/{auditTotal} passed
//                 </dd>
//               </div>
//               <div className="flex items-center justify-between gap-3">
//                 <dt className="text-muted-foreground">Go-live checks</dt>
//                 <dd className="font-medium tabular-nums text-foreground">
//                   {goLivePassed}/{goLiveTotal} passed
//                 </dd>
//               </div>
//               {reportFreshness.map((row) => (
//                 <div key={row.label} className="flex items-center justify-between gap-3">
//                   <dt className="text-muted-foreground">{row.label}</dt>
//                   <dd className="font-medium tabular-nums text-foreground">{row.value}</dd>
//                 </div>
//               ))}
//             </dl>
//           </section>
//         </div>
//       </div>
//     </div>
//   );
// }
