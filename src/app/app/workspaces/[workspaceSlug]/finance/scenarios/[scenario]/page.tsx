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
// import Link from "next/link";
// import { notFound } from "next/navigation";
//
// import { DocumentUploadForm } from "@/components/finance/document-upload-form";
// import { getWorkspaceAutomationPolicy } from "@/lib/finance/automation-policy";
// import { prisma } from "@/lib/prisma";
// import { requireWorkspaceAccess } from "@/lib/workspaces";
//
// const confirmationStatuses = [
//   "REQUIRES_BUSINESS_CONFIRMATION",
//   "PENDING_INTERNAL_REVIEW",
//   "PENDING_CUSTOMER_CONFIRMATION",
//   "APPROVED",
// ] as const;
//
// const scenarioDefinitions = {
//   sales: {
//     title: "Sales",
//     subtitle: "Sales document → Customer Invoice",
//     summary:
//       "For sales invoices and receivables. The goal is to take an AI-extracted sales document, confirm it per policy, and post it back to SQL as a customer invoice.",
//     targetSqlObject: "Customer Invoice",
//     targetDocumentType: "SALES_RECEIVABLE" as const,
//     returnLabel: "Back to the Sales playbook",
//     primaryActionLabel: "Upload a sales document",
//     primaryActionDescription:
//       "After upload, AI extraction runs automatically and you land in the AI workbench, with a link back to this playbook.",
//     fieldGroups: [
//       {
//         title: "Header fields",
//         items: [
//           "Document no",
//           "Document date",
//           "Customer",
//           "Currency",
//           "Due date",
//           "Total amount",
//         ],
//       },
//       {
//         title: "Line fields",
//         items: [
//           "Item code",
//           "Description",
//           "Quantity",
//           "Unit price",
//           "Tax code",
//           "Account code",
//         ],
//       },
//     ],
//     prompts: [
//       "Which sales documents are still unconfirmed?",
//       "Which sales documents had a customer confirmation email fail?",
//       "Which sales documents failed to sync to SQL?",
//     ],
//   },
//   purchase: {
//     title: "Purchase",
//     subtitle: "Purchase document → Supplier Invoice",
//     summary:
//       "For purchase invoices and payables. The goal is to take an AI-extracted purchase document, confirm it per policy, and post it back to SQL as a supplier invoice.",
//     targetSqlObject: "Supplier Invoice",
//     targetDocumentType: "PURCHASE_INVOICE" as const,
//     returnLabel: "Back to the Purchase playbook",
//     primaryActionLabel: "Upload a purchase document",
//     primaryActionDescription:
//       "After upload, AI extraction runs automatically and you land in the AI workbench, with a link back to this playbook.",
//     fieldGroups: [
//       {
//         title: "Header fields",
//         items: [
//           "Document no",
//           "Document date",
//           "Supplier",
//           "Currency",
//           "Due date",
//           "Total amount",
//         ],
//       },
//       {
//         title: "Line fields",
//         items: [
//           "Item code",
//           "Description",
//           "Quantity",
//           "Unit price",
//           "Tax code",
//           "Account code",
//         ],
//       },
//     ],
//     prompts: [
//       "Which purchase documents are pending accountant confirmation?",
//       "Which purchase documents are missing a supplier or business assignment?",
//       "Which purchase documents failed to sync to SQL this week?",
//     ],
//   },
//   "ai-ops": {
//     title: "AI Operations",
//     subtitle: "AI queries · exception tracking · daily operations",
//     summary:
//       "For operators and accountants chasing issues, checking status, and clearing exceptions every day. The goal isn't to enter a single document, but to let the assistant pinpoint blockers — pending confirmations, failed emails, failed syncs.",
//     targetSqlObject: "AI evidence cards + confirmation queue + sync jobs",
//     targetDocumentType: null,
//     returnLabel: "Back to the AI Operations playbook",
//     primaryActionLabel: "Open the AI workbench to chase exceptions",
//     primaryActionDescription:
//       "Once inside the AI workbench, the chat, evidence cards, and actions all keep a link back to this playbook.",
//     fieldGroups: [
//       {
//         title: "Business fields surfaced by evidence cards",
//         items: [
//           "Status (current step)",
//           "Counterparty",
//           "Amount",
//           "Risk level",
//           "Email delivery status",
//           "SQL result status",
//         ],
//       },
//       {
//         title: "Common action entry points",
//         items: [
//           "Evidence cards: send email, business confirm, accountant confirm, sync",
//           "Confirmation queue: business / accountant / customer confirmations",
//           "Sync jobs: classify failures, repair data, re-sync",
//         ],
//       },
//     ],
//     prompts: [
//       "Which high-risk documents are still unconfirmed?",
//       "Which customer confirmation emails failed to send?",
//       "Which documents failed to sync to SQL, and why?",
//     ],
//   },
// } as const;
//
// type ScenarioKey = keyof typeof scenarioDefinitions;
//
// function isScenarioKey(value: string): value is ScenarioKey {
//   return value in scenarioDefinitions;
// }
//
// function formatAmount(value: unknown) {
//   if (value === null || value === undefined) {
//     return null;
//   }
//
//   const amount = Number(value);
//   if (!Number.isFinite(amount)) {
//     return String(value);
//   }
//
//   return amount.toLocaleString("en-MY", {
//     minimumFractionDigits: 2,
//     maximumFractionDigits: 2,
//   });
// }
//
// type Tone = "soft" | "info" | "warn" | "ok" | "danger" | "accent";
//
// const TONE_CLASS: Record<Tone, string> = {
//   soft: "bg-secondary text-muted-foreground",
//   info: "bg-info-soft text-info",
//   warn: "bg-warn-soft text-warn",
//   ok: "bg-ok-soft text-ok",
//   danger: "bg-danger-soft text-danger",
//   accent: "bg-accent text-accent-foreground",
// };
//
// function documentStatusMeta(input: {
//   status: string;
//   lastDeliveryStatus?: string | null;
// }): { label: string; tone: Tone } {
//   if (
//     input.status === "PENDING_CUSTOMER_CONFIRMATION" &&
//     input.lastDeliveryStatus === "FAILED"
//   ) {
//     return { label: "Email failed to send", tone: "danger" };
//   }
//
//   switch (input.status) {
//     case "REQUIRES_BUSINESS_CONFIRMATION":
//       return { label: "Pending business assignment", tone: "warn" };
//     case "PENDING_INTERNAL_REVIEW":
//       return { label: "Pending accountant confirmation", tone: "warn" };
//     case "PENDING_CUSTOMER_CONFIRMATION":
//       return { label: "Awaiting customer reply", tone: "info" };
//     case "APPROVED":
//       return { label: "Confirmed, ready to sync", tone: "accent" };
//     case "SYNC_FAILED":
//       return { label: "Sync failed", tone: "danger" };
//     case "SYNCED":
//       return { label: "Synced", tone: "ok" };
//     default:
//       return { label: "In progress", tone: "soft" };
//   }
// }
//
// function withReturn(href: string, returnTo: string, returnLabel: string) {
//   const [base, hash] = href.split("#");
//   const params = new URLSearchParams({
//     returnTo,
//     returnLabel,
//   });
//   return `${base}${base.includes("?") ? "&" : "?"}${params.toString()}${
//     hash ? `#${hash}` : ""
//   }`;
// }
//
// function buildNormalPolicySummary(normalRequiresAccountantConfirmation: boolean) {
//   return normalRequiresAccountantConfirmation
//     ? "Normal documents post to SQL only after an internal accountant confirms."
//     : "Normal documents post to SQL automatically.";
// }
//
// function buildHighRiskPolicySummary(input: {
//   highRiskRequiresConfirmation: boolean;
//   highRiskConfirmationMode: "ACCOUNTANT_ONLY" | "ACCOUNTANT_OR_CUSTOMER";
// }) {
//   if (!input.highRiskRequiresConfirmation) {
//     return "High-risk / high-amount / low-confidence documents also post to SQL automatically.";
//   }
//
//   return input.highRiskConfirmationMode === "ACCOUNTANT_ONLY"
//     ? "High-risk / high-amount / low-confidence documents need accountant confirmation before sync."
//     : "High-risk / high-amount / low-confidence documents need customer or accountant confirmation before sync.";
// }
//
// type PreviewDocument = {
//   id: string;
//   sourceFileName: string;
//   status: string;
//   updatedAt: Date;
//   header: {
//     docNo: string | null;
//     totalAmount: unknown;
//     partyContact: {
//       name: string | null;
//     } | null;
//   } | null;
//   approvals: Array<{
//     lastDeliveryStatus: string | null;
//   }>;
// };
//
// function buildPreviewCard(financeBase: string, document: PreviewDocument) {
//   const deliveryStatus = document.approvals[0]?.lastDeliveryStatus || null;
//   const meta = documentStatusMeta({
//     status: document.status,
//     lastDeliveryStatus: deliveryStatus,
//   });
//   return {
//     href: `${financeBase}/documents/${document.id}`,
//     title: document.header?.docNo || document.sourceFileName || "Untitled document",
//     party: document.header?.partyContact?.name || "Counterparty not matched",
//     amount: formatAmount(document.header?.totalAmount),
//     statusLabel: meta.label,
//     statusTone: meta.tone,
//   };
// }
//
// export default async function FinanceScenarioPlaybookPage({
//   params,
// }: {
//   params: Promise<{ workspaceSlug: string; scenario: string }>;
// }) {
//   const { workspaceSlug, scenario } = await params;
//   if (!isScenarioKey(scenario)) {
//     notFound();
//   }
//
//   const access = await requireWorkspaceAccess({
//     workspaceSlug,
//     callbackUrl: `/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance/scenarios/${encodeURIComponent(scenario)}`,
//   });
//   const financeBase = `/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance`;
//   const playbookBase = `${financeBase}/scenarios/${encodeURIComponent(scenario)}`;
//   const scenarioConfig = scenarioDefinitions[scenario];
//
//   const [
//     policy,
//     workspaceProfile,
//     sessionCount,
//     salesCount,
//     salesSyncedCount,
//     salesPendingCount,
//     purchaseCount,
//     purchaseSyncedCount,
//     purchasePendingCount,
//     syncedCount,
//     failedCount,
//     pendingBusinessCount,
//     pendingInternalCount,
//     pendingCustomerCount,
//     highRiskPendingCount,
//     recentSalesDocuments,
//     recentPurchaseDocuments,
//     recentOpsDocuments,
//   ] = await Promise.all([
//     getWorkspaceAutomationPolicy(access.workspaceId),
//     prisma.workspace.findUnique({
//       where: { id: access.workspaceId },
//       select: {
//         financeContacts: {
//           where: { active: true },
//           select: { id: true },
//         },
//         financeStockItems: {
//           where: { active: true },
//           select: { id: true },
//         },
//         financeTaxCodes: {
//           where: { active: true },
//           select: { id: true },
//         },
//         financeSqlConnection: {
//           select: {
//             syncEnabled: true,
//             lastSyncStatus: true,
//           },
//         },
//       },
//     }),
//     prisma.financeAiChatSession.count({
//       where: { workspaceId: access.workspaceId },
//     }),
//     prisma.financeDocument.count({
//       where: {
//         workspaceId: access.workspaceId,
//         documentType: "SALES_RECEIVABLE",
//       },
//     }),
//     prisma.financeDocument.count({
//       where: {
//         workspaceId: access.workspaceId,
//         documentType: "SALES_RECEIVABLE",
//         status: "SYNCED",
//       },
//     }),
//     prisma.financeDocument.count({
//       where: {
//         workspaceId: access.workspaceId,
//         documentType: "SALES_RECEIVABLE",
//         status: {
//           in: [...confirmationStatuses],
//         },
//       },
//     }),
//     prisma.financeDocument.count({
//       where: {
//         workspaceId: access.workspaceId,
//         documentType: "PURCHASE_INVOICE",
//       },
//     }),
//     prisma.financeDocument.count({
//       where: {
//         workspaceId: access.workspaceId,
//         documentType: "PURCHASE_INVOICE",
//         status: "SYNCED",
//       },
//     }),
//     prisma.financeDocument.count({
//       where: {
//         workspaceId: access.workspaceId,
//         documentType: "PURCHASE_INVOICE",
//         status: {
//           in: [...confirmationStatuses],
//         },
//       },
//     }),
//     prisma.financeDocument.count({
//       where: {
//         workspaceId: access.workspaceId,
//         status: "SYNCED",
//       },
//     }),
//     prisma.financeDocument.count({
//       where: {
//         workspaceId: access.workspaceId,
//         status: "SYNC_FAILED",
//       },
//     }),
//     prisma.financeDocument.count({
//       where: {
//         workspaceId: access.workspaceId,
//         status: "REQUIRES_BUSINESS_CONFIRMATION",
//       },
//     }),
//     prisma.financeDocument.count({
//       where: {
//         workspaceId: access.workspaceId,
//         status: "PENDING_INTERNAL_REVIEW",
//       },
//     }),
//     prisma.financeDocument.count({
//       where: {
//         workspaceId: access.workspaceId,
//         status: "PENDING_CUSTOMER_CONFIRMATION",
//       },
//     }),
//     prisma.financeDocument.count({
//       where: {
//         workspaceId: access.workspaceId,
//         status: {
//           in: [...confirmationStatuses],
//         },
//         header: {
//           is: {
//             riskLevel: "HIGH_RISK",
//           },
//         },
//       },
//     }),
//     prisma.financeDocument.findMany({
//       where: {
//         workspaceId: access.workspaceId,
//         documentType: "SALES_RECEIVABLE",
//       },
//       orderBy: { updatedAt: "desc" },
//       take: 3,
//       select: {
//         id: true,
//         sourceFileName: true,
//         status: true,
//         updatedAt: true,
//         header: {
//           select: {
//             docNo: true,
//             totalAmount: true,
//             partyContact: {
//               select: {
//                 name: true,
//               },
//             },
//           },
//         },
//         approvals: {
//           where: {
//             approvalType: "CUSTOMER",
//           },
//           orderBy: { createdAt: "desc" },
//           take: 1,
//           select: {
//             lastDeliveryStatus: true,
//           },
//         },
//       },
//     }),
//     prisma.financeDocument.findMany({
//       where: {
//         workspaceId: access.workspaceId,
//         documentType: "PURCHASE_INVOICE",
//       },
//       orderBy: { updatedAt: "desc" },
//       take: 3,
//       select: {
//         id: true,
//         sourceFileName: true,
//         status: true,
//         updatedAt: true,
//         header: {
//           select: {
//             docNo: true,
//             totalAmount: true,
//             partyContact: {
//               select: {
//                 name: true,
//               },
//             },
//           },
//         },
//         approvals: {
//           where: {
//             approvalType: "CUSTOMER",
//           },
//           orderBy: { createdAt: "desc" },
//           take: 1,
//           select: {
//             lastDeliveryStatus: true,
//           },
//         },
//       },
//     }),
//     prisma.financeDocument.findMany({
//       where: {
//         workspaceId: access.workspaceId,
//         status: {
//           in: [
//             "REQUIRES_BUSINESS_CONFIRMATION",
//             "PENDING_INTERNAL_REVIEW",
//             "PENDING_CUSTOMER_CONFIRMATION",
//             "SYNC_FAILED",
//           ],
//         },
//       },
//       orderBy: { updatedAt: "desc" },
//       take: 3,
//       select: {
//         id: true,
//         sourceFileName: true,
//         status: true,
//         updatedAt: true,
//         header: {
//           select: {
//             docNo: true,
//             totalAmount: true,
//             partyContact: {
//               select: {
//                 name: true,
//               },
//             },
//           },
//         },
//         approvals: {
//           where: {
//             approvalType: "CUSTOMER",
//           },
//           orderBy: { createdAt: "desc" },
//           take: 1,
//           select: {
//             lastDeliveryStatus: true,
//           },
//         },
//       },
//     }),
//   ]);
//
//   if (!workspaceProfile) {
//     notFound();
//   }
//
//   const checklist = [
//     {
//       label: "SQL connection",
//       ready: Boolean(workspaceProfile.financeSqlConnection?.syncEnabled),
//       status: workspaceProfile.financeSqlConnection?.syncEnabled
//         ? "Ready"
//         : "Not configured",
//       hint: workspaceProfile.financeSqlConnection?.syncEnabled
//         ? "This workspace can already pull master data and post back to SQL."
//         : "Configure the SQL connection in workspace settings first.",
//       href: withReturn(
//         `${financeBase}/../settings#finance-sql-settings`,
//         playbookBase,
//         scenarioConfig.returnLabel,
//       ),
//     },
//     {
//       label: "Contact master data",
//       ready: workspaceProfile.financeContacts.length > 0,
//       status: workspaceProfile.financeContacts.length > 0 ? "Synced" : "Not synced",
//       hint:
//         workspaceProfile.financeContacts.length > 0
//           ? `${workspaceProfile.financeContacts.length} contacts synced.`
//           : "No contacts yet — check the sync result on the master data page.",
//       href: withReturn(
//         `${financeBase}/contacts`,
//         playbookBase,
//         scenarioConfig.returnLabel,
//       ),
//     },
//     {
//       label: "Stock items / tax codes",
//       ready:
//         workspaceProfile.financeStockItems.length > 0 &&
//         workspaceProfile.financeTaxCodes.length > 0,
//       status:
//         workspaceProfile.financeStockItems.length > 0 &&
//         workspaceProfile.financeTaxCodes.length > 0
//           ? "Synced"
//           : "Needs review",
//       hint: `${workspaceProfile.financeStockItems.length} stock items, ${workspaceProfile.financeTaxCodes.length} tax codes.`,
//       href: withReturn(
//         `${financeBase}/contacts`,
//         playbookBase,
//         scenarioConfig.returnLabel,
//       ),
//     },
//   ];
//
//   const normalPolicySummary = buildNormalPolicySummary(
//     policy.normalRequiresAccountantConfirmation,
//   );
//   const highRiskPolicySummary = buildHighRiskPolicySummary({
//     highRiskRequiresConfirmation: policy.highRiskRequiresConfirmation,
//     highRiskConfirmationMode: policy.highRiskConfirmationMode,
//   });
//
//   const salesPreviews = recentSalesDocuments.map((document) =>
//     buildPreviewCard(financeBase, document),
//   );
//   const purchasePreviews = recentPurchaseDocuments.map((document) =>
//     buildPreviewCard(financeBase, document),
//   );
//   const opsPreviews = recentOpsDocuments.map((document) =>
//     buildPreviewCard(financeBase, document),
//   );
//
//   const salesPlaybookHref = `${financeBase}/scenarios/sales`;
//   const purchasePlaybookHref = `${financeBase}/scenarios/purchase`;
//   const aiOpsPlaybookHref = `${financeBase}/scenarios/ai-ops`;
//   const returnLabel = scenarioConfig.returnLabel;
//   const aiWorkbenchHref = withReturn(
//     `${financeBase}/ai`,
//     playbookBase,
//     returnLabel,
//   );
//   const reviewQueueHref = withReturn(
//     `${financeBase}/reviews?tab=open`,
//     playbookBase,
//     returnLabel,
//   );
//   const syncJobsHref = withReturn(
//     `${financeBase}/sync-jobs`,
//     playbookBase,
//     returnLabel,
//   );
//
//   const overviewStats =
//     scenario === "sales"
//       ? [
//           { label: "Total sales documents", value: salesCount },
//           { label: "Synced", value: salesSyncedCount },
//           { label: "Pending / ready to sync", value: salesPendingCount },
//         ]
//       : scenario === "purchase"
//         ? [
//             { label: "Total purchase documents", value: purchaseCount },
//             { label: "Synced", value: purchaseSyncedCount },
//             { label: "Pending / ready to sync", value: purchasePendingCount },
//           ]
//         : [
//             { label: "AI sessions", value: sessionCount },
//             { label: "High-risk pending", value: highRiskPendingCount },
//             { label: "Sync failed", value: failedCount },
//           ];
//
//   const stepCards =
//     scenario === "sales"
//       ? [
//           {
//             step: "01",
//             title: "Confirm SQL and master data are ready",
//             detail:
//               "Make sure the SQL connection works and customer master data has been pulled in, so counterparty matching and posting don't stall later.",
//             href: withReturn(
//               `${financeBase}/../settings#finance-sql-settings`,
//               playbookBase,
//               returnLabel,
//             ),
//             actionLabel: "Check SQL settings",
//           },
//           {
//             step: "02",
//             title: "Upload the sales document for AI extraction",
//             detail:
//               "Once you upload the PDF, the system extracts the sales number, customer, amount, line items, and tax codes automatically.",
//             href: aiWorkbenchHref,
//             actionLabel: "Open AI workbench",
//           },
//           {
//             step: "03",
//             title: "Review the AI result and target SQL object",
//             detail:
//               "Check that the customer, line items, account codes, and tax codes are complete, and that the target object is still Customer Invoice.",
//             href: `${financeBase}/documents?type=sales`,
//             actionLabel: "View sales documents",
//           },
//           {
//             step: "04",
//             title: "Follow auto-sync, accountant, or customer confirmation",
//             detail:
//               "Normal and high-risk documents branch by the current policy. If a customer confirmation email fails, add the email or check the email service first.",
//             href: reviewQueueHref,
//             actionLabel: "Open confirmation queue",
//           },
//           {
//             step: "05",
//             title: "Check the SQL result landed on Customer Invoice",
//             detail:
//               "Confirm the SQL document number and status came back successful. On failure, fix the data per the error label and retry.",
//             href: syncJobsHref,
//             actionLabel: "View SQL result",
//           },
//         ]
//       : scenario === "purchase"
//         ? [
//             {
//               step: "01",
//               title: "Confirm SQL and master data are ready",
//               detail:
//                 "Make sure the SQL connection works and supplier and stock master data have been pulled in.",
//               href: withReturn(
//                 `${financeBase}/../settings#finance-sql-settings`,
//                 playbookBase,
//                 returnLabel,
//               ),
//               actionLabel: "Check SQL settings",
//             },
//             {
//               step: "02",
//               title: "Upload the purchase document for AI extraction",
//               detail:
//                 "Once you upload the PDF, the system extracts the purchase number, supplier, amount, line items, and tax codes.",
//               href: aiWorkbenchHref,
//               actionLabel: "Open AI workbench",
//             },
//             {
//               step: "03",
//               title: "Review the AI result and target SQL object",
//               detail:
//                 "Check that the supplier, line items, account codes, and tax codes are complete, and that the target object is still Supplier Invoice.",
//               href: `${financeBase}/documents?type=purchase`,
//               actionLabel: "View purchase documents",
//             },
//             {
//               step: "04",
//               title: "Follow auto-sync, accountant, or customer confirmation",
//               detail:
//                 "If the supplier isn't matched or the business assignment is unclear, finish business confirmation in the queue first, then decide on customer or accountant confirmation.",
//               href: reviewQueueHref,
//               actionLabel: "Open confirmation queue",
//             },
//             {
//               step: "05",
//               title: "Check the SQL result landed on Supplier Invoice",
//               detail:
//                 "Confirm the SQL document number and status came back successful. On failure, fix the supplier, account code, or target object first.",
//               href: syncJobsHref,
//               actionLabel: "View SQL result",
//             },
//           ]
//         : [
//             {
//               step: "01",
//               title: "Locate the issue in plain language first",
//               detail:
//                 "Don't start from the list. Ask the assistant directly: which high-risk documents are unconfirmed, which emails failed, which syncs failed.",
//               href: aiWorkbenchHref,
//               actionLabel: "Open AI workbench",
//             },
//             {
//               step: "02",
//               title: "Act straight from the evidence card",
//               detail:
//                 "Each evidence card next to an answer can already send email, confirm business, confirm as accountant, sync to SQL, or jump to document details and sync jobs.",
//               href: aiWorkbenchHref,
//               actionLabel: "Use AI evidence cards",
//             },
//             {
//               step: "03",
//               title: "Move to the confirmation queue for batches",
//               detail:
//                 "For bulk confirmations, go to the confirmation queue and work through business, accountant, and customer confirmations by tab.",
//               href: reviewQueueHref,
//               actionLabel: "Open confirmation queue",
//             },
//             {
//               step: "04",
//               title: "Repair failures from sync jobs",
//               detail:
//                 "The sync jobs page groups failures by type and gives a repair entry point — add a contact, add an account code, confirm the target object, or check SQL settings.",
//               href: syncJobsHref,
//               actionLabel: "View failed syncs",
//             },
//             {
//               step: "05",
//               title: "Return to the launchpad for the next round",
//               detail:
//                 "When done, head back to the launchpad process overview, or keep chasing the next batch of exceptions in the AI workbench.",
//               href: `${financeBase}?focusStep=04#finance-process-overview`,
//               actionLabel: "Back to launchpad overview",
//             },
//           ];
//
//   const commonIssueLinks =
//     scenario === "ai-ops"
//       ? [
//           {
//             label: "View high-risk pending",
//             href: withReturn(
//               `${financeBase}/reviews?tab=open&risk=high`,
//               playbookBase,
//               returnLabel,
//             ),
//           },
//           {
//             label: "View failed customer emails",
//             href: withReturn(
//               `${financeBase}/reviews?tab=customer&delivery=failed`,
//               playbookBase,
//               returnLabel,
//             ),
//           },
//           {
//             label: "View failed syncs",
//             href: withReturn(
//               `${financeBase}/sync-jobs?status=failed`,
//               playbookBase,
//               returnLabel,
//             ),
//           },
//         ]
//       : [
//           {
//             label: "Pending business assignment",
//             href: withReturn(
//               `${financeBase}/reviews?tab=business`,
//               playbookBase,
//               returnLabel,
//             ),
//           },
//           {
//             label: "Awaiting customer / failed emails",
//             href: withReturn(
//               `${financeBase}/reviews?tab=customer`,
//               playbookBase,
//               returnLabel,
//             ),
//           },
//           {
//             label: "Repair failed syncs",
//             href: withReturn(
//               `${financeBase}/sync-jobs?status=failed`,
//               playbookBase,
//               returnLabel,
//             ),
//           },
//         ];
//
//   const currentPreviewCards =
//     scenario === "sales"
//       ? salesPreviews
//       : scenario === "purchase"
//         ? purchasePreviews
//         : opsPreviews;
//
//   const uploadRedirectPath = scenarioConfig.targetDocumentType
//     ? withReturn(`${financeBase}/ai`, playbookBase, returnLabel)
//     : null;
//
//   const cardClass = "rounded-lg border border-border bg-card p-5 shadow-sm";
//   const eyebrowClass =
//     "text-[12px] font-semibold uppercase tracking-[0.04em] text-muted-foreground";
//   const headingClass = "mt-1 text-sm font-semibold text-foreground";
//
//   return (
//     <div className="space-y-5">
//       {/* Header */}
//       <section className={cardClass}>
//         <div className="flex flex-wrap items-start justify-between gap-4">
//           <div className="min-w-0">
//             <div className={eyebrowClass}>Scenario playbook</div>
//             <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground">
//               {scenarioConfig.title}
//             </h1>
//             <div className="mt-1 text-base text-muted-foreground">
//               {scenarioConfig.subtitle}
//             </div>
//             <p className="mt-3 max-w-4xl text-sm leading-6 text-muted-foreground">
//               {scenarioConfig.summary}
//             </p>
//           </div>
//           <div className="flex flex-wrap gap-2">
//             <Link
//               href={`${financeBase}#finance-process-overview`}
//               className="inline-flex h-9 items-center rounded-md border border-input bg-card px-3 text-[13px] font-medium text-foreground transition hover:bg-muted"
//             >
//               Back to launchpad
//             </Link>
//             <Link
//               href={`${financeBase}/blueprint`}
//               className="inline-flex h-9 items-center rounded-md border border-input bg-card px-3 text-[13px] font-medium text-foreground transition hover:bg-muted"
//             >
//               System blueprint
//             </Link>
//             <Link
//               href={scenario === "ai-ops" ? aiWorkbenchHref : reviewQueueHref}
//               className="inline-flex h-9 items-center rounded-md bg-primary px-3 text-[13px] font-medium text-primary-foreground transition hover:bg-primary/90"
//             >
//               {scenarioConfig.primaryActionLabel}
//             </Link>
//           </div>
//         </div>
//         <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
//           {overviewStats.map((stat) => (
//             <div
//               key={stat.label}
//               className="rounded-md border border-border bg-muted/40 px-4 py-3"
//             >
//               <div className="text-[12.5px] text-muted-foreground">
//                 {stat.label}
//               </div>
//               <div className="mt-1 text-[22px] font-semibold tabular-nums text-foreground">
//                 {stat.value}
//               </div>
//             </div>
//           ))}
//         </div>
//       </section>
//
//       {/* Pre-flight checklist + policy */}
//       <section className="grid gap-5 xl:grid-cols-[0.9fr_1.1fr]">
//         <article className={cardClass}>
//           <div className={eyebrowClass}>Before you start</div>
//           <h2 className={headingClass}>Confirm these three first</h2>
//           <div className="mt-3 space-y-2.5">
//             {checklist.map((item) => (
//               <Link
//                 key={item.label}
//                 href={item.href}
//                 className="block rounded-md border border-border bg-muted/40 px-4 py-3 transition hover:border-accent-border hover:bg-card"
//               >
//                 <div className="flex items-center justify-between gap-3">
//                   <div className="text-[13px] font-semibold text-foreground">
//                     {item.label}
//                   </div>
//                   <span
//                     className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${
//                       item.ready ? TONE_CLASS.ok : TONE_CLASS.warn
//                     }`}
//                   >
//                     <span className="h-1.5 w-1.5 rounded-full bg-current" />
//                     {item.status}
//                   </span>
//                 </div>
//                 <div className="mt-1.5 text-[12.5px] text-muted-foreground">
//                   {item.hint}
//                 </div>
//               </Link>
//             ))}
//           </div>
//         </article>
//
//         <article className={cardClass}>
//           <div className={eyebrowClass}>Current policy branch</div>
//           <h2 className={headingClass}>How this scenario routes today</h2>
//           <div className="mt-3 space-y-3">
//             <div className="rounded-md border border-border bg-muted/40 px-4 py-3">
//               <div className="text-[13px] font-semibold text-foreground">
//                 Normal documents
//               </div>
//               <div className="mt-1 text-sm leading-6 text-muted-foreground">
//                 {normalPolicySummary}
//               </div>
//             </div>
//             <div className="rounded-md border border-border bg-muted/40 px-4 py-3">
//               <div className="text-[13px] font-semibold text-foreground">
//                 High-risk / high-amount / low-confidence documents
//               </div>
//               <div className="mt-1 text-sm leading-6 text-muted-foreground">
//                 {highRiskPolicySummary}
//               </div>
//             </div>
//             <Link
//               href={withReturn(
//                 `${financeBase}/../settings#finance-policy-settings`,
//                 playbookBase,
//                 returnLabel,
//               )}
//               className="inline-flex w-fit items-center rounded-md border border-input bg-card px-3 py-2 text-[13px] font-medium text-foreground transition hover:bg-muted"
//             >
//               Adjust auto-sync / confirmation policy
//             </Link>
//           </div>
//         </article>
//       </section>
//
//       {/* Steps */}
//       <section className={cardClass}>
//         <div className={eyebrowClass}>Steps</div>
//         <h2 className={headingClass}>Five steps to run {scenarioConfig.title}</h2>
//         <div className="mt-3 grid gap-3 xl:grid-cols-5">
//           {stepCards.map((step) => (
//             <article
//               key={step.step}
//               className="flex flex-col rounded-md border border-border bg-muted/40 p-4"
//             >
//               <div className="text-[11px] font-bold tracking-wide text-muted-foreground">
//                 STEP {step.step}
//               </div>
//               <div className="mt-2 text-[13px] font-semibold text-foreground">
//                 {step.title}
//               </div>
//               <div className="mt-1.5 flex-1 text-[12.5px] leading-6 text-muted-foreground">
//                 {step.detail}
//               </div>
//               <Link
//                 href={step.href}
//                 className="mt-3 inline-flex w-fit items-center rounded-md border border-input bg-card px-3 py-1.5 text-[12.5px] font-medium text-foreground transition hover:bg-muted"
//               >
//                 {step.actionLabel}
//               </Link>
//             </article>
//           ))}
//         </div>
//       </section>
//
//       {/* Field check + recent objects */}
//       <section className="grid gap-5 xl:grid-cols-2">
//         <article className={cardClass}>
//           <div className={eyebrowClass}>SQL field check</div>
//           <h2 className={headingClass}>Fields to confirm for this scenario</h2>
//           <p className="mt-2 text-sm text-muted-foreground">
//             Target object:{" "}
//             <span className="font-semibold text-foreground">
//               {scenarioConfig.targetSqlObject}
//             </span>
//           </p>
//           <div className="mt-3 space-y-3">
//             {scenarioConfig.fieldGroups.map((group) => (
//               <div
//                 key={group.title}
//                 className="rounded-md border border-border bg-muted/40 px-4 py-3"
//               >
//                 <div className="text-[13px] font-semibold text-foreground">
//                   {group.title}
//                 </div>
//                 <div className="mt-2 flex flex-wrap gap-1.5">
//                   {group.items.map((item) => (
//                     <span
//                       key={item}
//                       className="rounded-full bg-secondary px-2.5 py-0.5 text-[12px] text-muted-foreground"
//                     >
//                       {item}
//                     </span>
//                   ))}
//                 </div>
//               </div>
//             ))}
//           </div>
//         </article>
//
//         <article className={cardClass}>
//           <div className={eyebrowClass}>Current objects</div>
//           <h2 className={headingClass}>Recent documents to look at first</h2>
//           <div className="mt-3 space-y-2.5">
//             {currentPreviewCards.length ? (
//               currentPreviewCards.map((item) => (
//                 <Link
//                   key={item.href}
//                   href={item.href}
//                   className="block rounded-md border border-border bg-muted/40 px-4 py-3 transition hover:border-accent-border hover:bg-card"
//                 >
//                   <div className="flex items-start justify-between gap-3">
//                     <div className="min-w-0">
//                       <div className="truncate text-[13px] font-semibold text-foreground">
//                         {item.title}
//                       </div>
//                       <div className="mt-0.5 text-[12.5px] text-muted-foreground">
//                         {item.party}
//                       </div>
//                     </div>
//                     <span
//                       className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${TONE_CLASS[item.statusTone]}`}
//                     >
//                       <span className="h-1.5 w-1.5 rounded-full bg-current" />
//                       {item.statusLabel}
//                     </span>
//                   </div>
//                   <div className="mt-1.5 text-[12.5px] tabular-nums text-muted-foreground">
//                     {item.amount ? `RM ${item.amount}` : "Amount not recognised"}
//                   </div>
//                 </Link>
//               ))
//             ) : (
//               <div className="rounded-md border border-dashed border-border bg-muted/40 px-4 py-5 text-sm text-muted-foreground">
//                 No recent objects to show yet.
//               </div>
//             )}
//           </div>
//         </article>
//       </section>
//
//       {/* Common issues + AI prompts */}
//       <section className="grid gap-5 xl:grid-cols-2">
//         <article className={cardClass}>
//           <div className={eyebrowClass}>Common issues</div>
//           <h2 className={headingClass}>If you get stuck, start here</h2>
//           <div className="mt-3 space-y-2.5">
//             {commonIssueLinks.map((item) => (
//               <Link
//                 key={item.label}
//                 href={item.href}
//                 className="block rounded-md border border-border bg-muted/40 px-4 py-3 text-[13px] font-medium text-foreground transition hover:border-accent-border hover:bg-card"
//               >
//                 {item.label}
//               </Link>
//             ))}
//           </div>
//         </article>
//
//         <article className={cardClass}>
//           <div className={eyebrowClass}>AI prompt templates</div>
//           <h2 className={headingClass}>When unsure, start with these</h2>
//           <div className="mt-3 space-y-2.5">
//             {scenarioConfig.prompts.map((prompt) => (
//               <div
//                 key={prompt}
//                 className="rounded-md border border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground"
//               >
//                 {prompt}
//               </div>
//             ))}
//           </div>
//         </article>
//       </section>
//
//       {/* Direct start */}
//       {uploadRedirectPath && scenarioConfig.targetDocumentType ? (
//         <section className={cardClass}>
//           <div className={eyebrowClass}>Start now</div>
//           <h2 className={headingClass}>{scenarioConfig.primaryActionLabel}</h2>
//           <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
//             {scenarioConfig.primaryActionDescription}
//           </p>
//           <div className="mt-4">
//             <DocumentUploadForm
//               workspaceSlug={workspaceSlug}
//               autoExtract
//               redirectPath={uploadRedirectPath}
//               title={scenarioConfig.primaryActionLabel}
//               description={scenarioConfig.primaryActionDescription}
//               submitLabel={scenarioConfig.primaryActionLabel}
//               defaultDocumentType={scenarioConfig.targetDocumentType}
//               lockDocumentType
//             />
//           </div>
//         </section>
//       ) : null}
//
//       {scenario === "ai-ops" ? (
//         <section className={cardClass}>
//           <div className={eyebrowClass}>Start now</div>
//           <h2 className={headingClass}>Open the AI workbench to chase exceptions</h2>
//           <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
//             Ask the template questions above, or continue from recent documents and evidence cards. The AI workbench keeps a link back to this playbook.
//           </p>
//           <div className="mt-4 flex flex-wrap gap-2">
//             <Link
//               href={aiWorkbenchHref}
//               className="inline-flex h-9 items-center rounded-md bg-primary px-3 text-[13px] font-medium text-primary-foreground transition hover:bg-primary/90"
//             >
//               Open AI workbench
//             </Link>
//             <Link
//               href={reviewQueueHref}
//               className="inline-flex h-9 items-center rounded-md border border-input bg-card px-3 text-[13px] font-medium text-foreground transition hover:bg-muted"
//             >
//               Open confirmation queue
//             </Link>
//           </div>
//         </section>
//       ) : null}
//
//       {/* Scenario switcher */}
//       <section className="grid gap-3 md:grid-cols-3">
//         {[
//           {
//             href: salesPlaybookHref,
//             active: scenario === "sales",
//             title: "Sales",
//             subtitle: "Sales document → Customer Invoice",
//           },
//           {
//             href: purchasePlaybookHref,
//             active: scenario === "purchase",
//             title: "Purchase",
//             subtitle: "Purchase document → Supplier Invoice",
//           },
//           {
//             href: aiOpsPlaybookHref,
//             active: scenario === "ai-ops",
//             title: "AI Operations",
//             subtitle: "AI queries · exception tracking",
//           },
//         ].map((item) => (
//           <Link
//             key={item.href}
//             href={item.href}
//             className={`rounded-lg border px-4 py-3 shadow-sm transition ${
//               item.active
//                 ? "border-accent-border bg-accent"
//                 : "border-border bg-card hover:border-accent-border hover:bg-muted/40"
//             }`}
//           >
//             <div
//               className={`text-[13px] font-semibold ${
//                 item.active ? "text-accent-foreground" : "text-foreground"
//               }`}
//             >
//               {item.title}
//             </div>
//             <div className="mt-0.5 text-[12.5px] text-muted-foreground">
//               {item.subtitle}
//             </div>
//           </Link>
//         ))}
//       </section>
//     </div>
//   );
// }
