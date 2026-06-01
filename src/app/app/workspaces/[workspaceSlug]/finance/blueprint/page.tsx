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
//
// import { ScenarioAcceptanceChecklists } from "@/components/finance/scenario-acceptance-checklists";
// import { prisma } from "@/lib/prisma";
// import { requireWorkspaceAccess } from "@/lib/workspaces";
//
// const scenarioCards = [
//   {
//     key: "sales",
//     title: "Sales",
//     subtitle: "Sales document → Customer Invoice",
//     summary:
//       "SQL first syncs customers, stock items, and tax codes. An accountant uploads the sales document; after AI extraction it follows auto-sync, accountant, or customer confirmation, then posts back to SQL as a customer invoice.",
//     pages: [
//       "Launchpad — overall progress and exceptions",
//       "AI workbench — upload and ask status",
//       "Document detail — check extracted fields",
//       "Confirmation queue — customer / accountant",
//       "Sync jobs — customer invoice result",
//     ],
//     href: "scenarios/sales",
//   },
//   {
//     key: "purchase",
//     title: "Purchase",
//     subtitle: "Purchase document → Supplier Invoice",
//     summary:
//       "SQL first syncs suppliers, stock items, and tax codes. An accountant uploads the purchase document; after AI extraction it is confirmed per policy and posted back to SQL as a supplier invoice.",
//     pages: [
//       "Launchpad — purchase flow and exceptions",
//       "AI workbench — upload and ask",
//       "Document detail — supplier / account / target",
//       "Confirmation queue — business / accountant / customer",
//       "Sync jobs — supplier invoice result",
//     ],
//     href: "scenarios/purchase",
//   },
//   {
//     key: "ai-ops",
//     title: "AI Operations",
//     subtitle: "AI queries · exception operations",
//     summary:
//       "Operators or accountants ask the assistant directly. It returns evidence cards that lead straight into the confirmation queue, document details, or sync jobs to clear exceptions.",
//     pages: [
//       "AI workbench — natural-language Q&A and card actions",
//       "Confirmation queue — work pending documents in bulk",
//       "Sync jobs — handle failed posts",
//       "Document detail — fix fields, return to context",
//       "Launchpad — review the overview and next step",
//     ],
//     href: "scenarios/ai-ops",
//   },
// ] as const;
//
// const pageMap = [
//   {
//     title: "Launchpad",
//     summary:
//       "The control centre. Process overview, key exceptions, today's queues, scenario entry points, and upload.",
//   },
//   {
//     title: "Scenario playbook",
//     summary:
//       "Step-by-step guides explaining each scenario's steps, fields, exception entry points, and AI prompts.",
//   },
//   {
//     title: "AI workbench",
//     summary:
//       "Upload documents, view recent documents, ask the assistant, and act on evidence cards — send email, confirm, sync.",
//   },
//   {
//     title: "Documents",
//     summary:
//       "Browse documents by sales / purchase, status, and exception, for manual spot-checks or list-style work.",
//   },
//   {
//     title: "Document detail",
//     summary:
//       "Check and fix extracted fields, view the customer confirmation and SQL result sections, and catch deep links from AI or failed syncs.",
//   },
//   {
//     title: "Confirmation queue",
//     summary:
//       "Work through pending business assignment, accountant confirmation, customer confirmation, and ready-to-sync documents.",
//   },
//   {
//     title: "Sync jobs",
//     summary:
//       "Track SQL posting jobs, classified failure reasons, and retries, with a loop back to the document.",
//   },
//   {
//     title: "Master data",
//     summary:
//       "View customers, suppliers, stock items, and tax codes synced from SQL, and fix contact emails here.",
//   },
// ] as const;
//
// const documentLifecycle = [
//   { step: "1", label: "Uploaded", gate: false },
//   { step: "2", label: "Extracting", gate: false },
//   { step: "3", label: "Review & confirm", gate: true },
//   { step: "4", label: "Approved", gate: false },
//   { step: "5", label: "Syncing", gate: false },
//   { step: "6", label: "Synced", gate: false },
// ] as const;
//
// const dataModel = [
//   {
//     name: "Documents",
//     desc: "Each document has a summary (dates, totals) and a list of line items.",
//     relation: "linked to",
//   },
//   {
//     name: "Parties",
//     desc: "The customers and suppliers a document belongs to.",
//     relation: "draw on",
//   },
//   {
//     name: "Master data",
//     desc: "Shared reference lists: stock items, tax codes, and payment terms.",
//     relation: "feed",
//   },
//   {
//     name: "Sync jobs",
//     desc: "Each approved document becomes a job that posts it to your accounting system.",
//     relation: null,
//   },
// ] as const;
//
// const statusFlow = [
//   {
//     label: "Uploaded",
//     tone: "soft" as const,
//     meaning: "Just uploaded, waiting for AI extraction.",
//   },
//   {
//     label: "Pending business assignment",
//     tone: "warn" as const,
//     meaning: "Extracted, but the party, role, or target object isn't confirmed yet.",
//   },
//   {
//     label: "Pending accountant confirmation",
//     tone: "warn" as const,
//     meaning: "Needs an internal accountant to confirm.",
//   },
//   {
//     label: "Awaiting customer reply",
//     tone: "info" as const,
//     meaning: "Needs customer confirmation, or the email has been sent and is awaiting a reply.",
//   },
//   {
//     label: "Approved",
//     tone: "accent" as const,
//     meaning: "Confirmation complete, waiting to post to SQL.",
//   },
//   {
//     label: "Sync failed",
//     tone: "danger" as const,
//     meaning: "Posting to SQL was attempted but failed on data or the service.",
//   },
//   {
//     label: "Synced",
//     tone: "ok" as const,
//     meaning: "Successfully posted to SQL.",
//   },
// ] as const;
//
// const dataMapping = [
//   {
//     title: "SQL → workspace master data",
//     items: [
//       "Customers & suppliers → Contacts",
//       "Stock items → Stock items",
//       "Tax → Tax codes",
//       "Terms → Payment terms",
//     ],
//   },
//   {
//     title: "Workspace document → SQL object",
//     items: [
//       "Sales document → Customer Invoice",
//       "Purchase document → Supplier Invoice",
//     ],
//   },
//   {
//     title: "Fields to confirm first after extraction",
//     items: [
//       "Document no, date, due date",
//       "Counterparty and contact email",
//       "Currency and total amount",
//       "Item code, quantity, unit price, tax code, account code",
//       "Target object, sync decision, risk level",
//     ],
//   },
// ] as const;
//
// const implementationOrder = [
//   "Connect SQL and confirm master data synced.",
//   "Configure normal / high-risk document policy.",
//   "Upload sales / purchase documents in the AI workbench.",
//   "Run the confirmation queue, customer confirmation, and sync result end to end.",
//   "Use AI Operations to clear exceptions.",
// ] as const;
//
// const scenarioAcceptanceChecklists = [
//   {
//     title: "Sales acceptance checklist",
//     subtitle: "Sales document → Customer Invoice",
//     href: "scenarios/sales",
//     checks: [
//       {
//         step: "1. Master data ready",
//         expected:
//           "On the launchpad or settings you can see the SQL connection verified, and customers / stock items / tax codes have synced counts.",
//       },
//       {
//         step: "2. Upload a sales document",
//         expected:
//           "After uploading a PDF from the launchpad, playbook, or AI workbench, the document becomes Uploaded and appears in the AI workbench recent list.",
//       },
//       {
//         step: "3. AI extraction complete",
//         expected:
//           "The document detail shows header fields, line items, risk level, and current step. If fields are missing, the AI or detail page guides you to fix them.",
//       },
//       {
//         step: "4. Business assignment confirmed",
//         expected:
//           "You can pick a customer and confirm the target object as Customer Invoice; the document then branches to auto-sync, accountant, or customer confirmation.",
//       },
//       {
//         step: "5. Normal policy check",
//         expected:
//           "When normal documents require accountant confirmation, the document goes to pending accountant confirmation; when off, it auto-syncs.",
//       },
//       {
//         step: "6. High-risk policy check",
//         expected:
//           "When high-risk confirmation is on, the document goes to accountant or customer confirmation; when off, it can auto-sync.",
//       },
//       {
//         step: "7. Customer confirmation path",
//         expected:
//           "If moved to customer confirmation, the queue, detail, and AI evidence card can all send the email; after the customer confirms, the document is approved or synced.",
//       },
//       {
//         step: "8. SQL result check",
//         expected:
//           "After a successful sync, both sync jobs and the document detail show the Customer Invoice SQL document number and status.",
//       },
//       {
//         step: "9. Failure repair check",
//         expected:
//           "If a customer, account code, or tax code is missing, or the SQL call fails, the system shows an error label and lets you jump to fix it from AI, queue, or sync jobs.",
//       },
//     ],
//   },
//   {
//     title: "Purchase acceptance checklist",
//     subtitle: "Purchase document → Supplier Invoice",
//     href: "scenarios/purchase",
//     checks: [
//       {
//         step: "1. Master data ready",
//         expected:
//           "On the launchpad or settings you can see the SQL connection verified, and suppliers / stock items / tax codes have synced counts.",
//       },
//       {
//         step: "2. Upload a purchase document",
//         expected:
//           "After uploading a PDF, the document becomes Uploaded and appears in the AI workbench or the documents list.",
//       },
//       {
//         step: "3. AI extraction complete",
//         expected:
//           "The document detail shows the supplier, amount, line items, risk level, and current step; incomplete extractions can be completed manually.",
//       },
//       {
//         step: "4. Business assignment confirmed",
//         expected:
//           "You can pick a supplier and confirm the target object as Supplier Invoice; the document then branches to auto-sync, accountant, or customer confirmation.",
//       },
//       {
//         step: "5. Normal policy check",
//         expected:
//           "When normal documents require accountant confirmation, the purchase document goes to pending accountant confirmation; when off, it auto-syncs.",
//       },
//       {
//         step: "6. High-risk policy check",
//         expected:
//           "When high-risk confirmation is on, the purchase document goes to accountant or customer confirmation; when off, it auto-syncs.",
//       },
//       {
//         step: "7. SQL result check",
//         expected:
//           "After a successful sync, both sync jobs and the document detail show the Supplier Invoice SQL document number and status.",
//       },
//       {
//         step: "8. Failure repair check",
//         expected:
//           "If a supplier, account code, or tax code is missing, or the SQL call fails, the system lets you jump to the fix from AI, queue, or sync jobs.",
//       },
//     ],
//   },
//   {
//     title: "AI Operations acceptance checklist",
//     subtitle: "AI queries · exception operations",
//     href: "scenarios/ai-ops",
//     checks: [
//       {
//         step: "1. AI Q&A entry point",
//         expected:
//           "In the AI workbench you can ask which high-risk documents are unconfirmed or which syncs failed, and get a structured answer.",
//       },
//       {
//         step: "2. Evidence cards are actionable",
//         expected:
//           "The evidence cards next to an answer can open details, enter the confirmation queue, send customer emails, and do business, accountant, or sync actions.",
//       },
//       {
//         step: "3. Receipt and next step",
//         expected:
//           "After a card action runs, it shows a receipt, a next-step button, and a button back to the original context.",
//       },
//       {
//         step: "4. Readable error labels",
//         expected:
//           "Email and SQL failures carry business labels, such as missing contact email, missing account code, or no SQL connection.",
//       },
//       {
//         step: "5. Exception repair path",
//         expected:
//           "After leaving an evidence card to fix a contact, account code, target object, or setting, you can return to the original AI context.",
//       },
//       {
//         step: "6. Queue and sync jobs together",
//         expected:
//           "Issues the AI finds lead straight to a filtered confirmation queue or failed sync jobs, not just a plain-language answer.",
//       },
//       {
//         step: "7. Launchpad linkage",
//         expected:
//           "After clearing exceptions, the launchpad shows the process overview, key exceptions, and today's queue counts changing.",
//       },
//     ],
//   },
// ] as const;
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
// export default async function FinanceBlueprintPage({
//   params,
// }: {
//   params: Promise<{ workspaceSlug: string }>;
// }) {
//   const { workspaceSlug } = await params;
//   const access = await requireWorkspaceAccess({
//     workspaceSlug,
//     callbackUrl: `/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance/blueprint`,
//   });
//
//   const financeBase = `/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance`;
//   const [
//     sqlConnection,
//     customerCount,
//     supplierCount,
//     stockCount,
//     taxCount,
//     salesCount,
//     salesExtractedCount,
//     salesBusinessConfirmedCount,
//     salesCustomerSentCount,
//     salesCustomerDecidedCount,
//     salesSyncedCount,
//     salesFailedCount,
//     purchaseCount,
//     purchaseExtractedCount,
//     purchaseBusinessConfirmedCount,
//     purchaseSyncedCount,
//     purchaseFailedCount,
//     aiSessionCount,
//     aiCitationMessageCount,
//     syncErrorCategoryCount,
//     deliveryFailureCount,
//     pendingReviewCount,
//   ] = await Promise.all([
//     prisma.financeSqlConnection.findUnique({
//       where: { workspaceId: access.workspaceId },
//       select: {
//         syncEnabled: true,
//         lastVerifiedStatus: true,
//       },
//     }),
//     prisma.financeContact.count({
//       where: {
//         workspaceId: access.workspaceId,
//         active: true,
//         contactType: "CUSTOMER",
//       },
//     }),
//     prisma.financeContact.count({
//       where: {
//         workspaceId: access.workspaceId,
//         active: true,
//         contactType: "SUPPLIER",
//       },
//     }),
//     prisma.financeStockItem.count({
//       where: {
//         workspaceId: access.workspaceId,
//         active: true,
//       },
//     }),
//     prisma.financeTaxCode.count({
//       where: {
//         workspaceId: access.workspaceId,
//         active: true,
//       },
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
//         extractions: {
//           some: {},
//         },
//       },
//     }),
//     prisma.financeDocument.count({
//       where: {
//         workspaceId: access.workspaceId,
//         documentType: "SALES_RECEIVABLE",
//         header: {
//           is: {
//             businessConfirmationStatus: "CONFIRMED",
//             resolvedSqlObjectType: "CUSTOMERINVOICE",
//           },
//         },
//       },
//     }),
//     prisma.financeApprovalTask.count({
//       where: {
//         approvalType: "CUSTOMER",
//         sentCount: {
//           gt: 0,
//         },
//         document: {
//           workspaceId: access.workspaceId,
//           documentType: "SALES_RECEIVABLE",
//         },
//       },
//     }),
//     prisma.financeApprovalTask.count({
//       where: {
//         approvalType: "CUSTOMER",
//         status: {
//           in: ["APPROVED", "REJECTED"],
//         },
//         document: {
//           workspaceId: access.workspaceId,
//           documentType: "SALES_RECEIVABLE",
//         },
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
//         status: "SYNC_FAILED",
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
//         extractions: {
//           some: {},
//         },
//       },
//     }),
//     prisma.financeDocument.count({
//       where: {
//         workspaceId: access.workspaceId,
//         documentType: "PURCHASE_INVOICE",
//         header: {
//           is: {
//             businessConfirmationStatus: "CONFIRMED",
//             resolvedSqlObjectType: {
//               in: ["PURCHASEINVOICE", "SUPPLIERINVOICE"],
//             },
//           },
//         },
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
//         status: "SYNC_FAILED",
//       },
//     }),
//     prisma.financeAiChatSession.count({
//       where: { workspaceId: access.workspaceId },
//     }),
//     prisma.financeAiChatMessage.count({
//       where: {
//         role: "ASSISTANT",
//         citationsJson: {
//           not: null,
//         },
//         session: {
//           workspaceId: access.workspaceId,
//         },
//       },
//     }),
//     prisma.financeSqlSyncLog.count({
//       where: {
//         errorCategory: {
//           not: null,
//         },
//         job: {
//           workspaceId: access.workspaceId,
//         },
//       },
//     }),
//     prisma.financeApprovalTask.count({
//       where: {
//         approvalType: "CUSTOMER",
//         lastDeliveryStatus: "FAILED",
//         document: {
//           workspaceId: access.workspaceId,
//         },
//       },
//     }),
//     prisma.financeDocument.count({
//       where: {
//         workspaceId: access.workspaceId,
//         status: {
//           in: [
//             "REQUIRES_BUSINESS_CONFIRMATION",
//             "PENDING_INTERNAL_REVIEW",
//             "PENDING_CUSTOMER_CONFIRMATION",
//             "APPROVED",
//           ],
//         },
//       },
//     }),
//   ]);
//
//   const sqlReady =
//     Boolean(sqlConnection?.syncEnabled) &&
//     sqlConnection?.lastVerifiedStatus === "SUCCEEDED";
//
//   const scenarioAcceptancePanels = scenarioAcceptanceChecklists.map((scenario) => ({
//     ...scenario,
//     checks: scenario.checks.map((check) => {
//       let evidence:
//         | {
//             status: "detected" | "missing" | "config";
//             summary: string;
//             detail: string;
//             autoCheck?: boolean;
//           }
//         | undefined;
//
//       if (scenario.href === "scenarios/sales") {
//         switch (check.step) {
//           case "1. Master data ready":
//             evidence =
//               sqlReady && customerCount > 0 && stockCount > 0 && taxCount > 0
//                 ? {
//                     status: "detected",
//                     summary: "Sales master data is ready",
//                     detail: `SQL verified; ${customerCount} customers, ${stockCount} stock items, ${taxCount} tax codes.`,
//                     autoCheck: true,
//                   }
//                 : {
//                     status: "missing",
//                     summary: "Master data or SQL verification still missing",
//                     detail: `SQL ${sqlReady ? "verified" : "not verified"}; ${customerCount} customers, ${stockCount} stock items, ${taxCount} tax codes.`,
//                   };
//             break;
//           case "2. Upload a sales document":
//             evidence =
//               salesCount > 0
//                 ? {
//                     status: "detected",
//                     summary: `${salesCount} sales documents detected`,
//                     detail: "Sales documents already exist, so you can verify the flow after upload.",
//                     autoCheck: true,
//                   }
//                 : {
//                     status: "missing",
//                     summary: "No sales documents yet",
//                     detail: "Upload at least one sales document before checking the Sales scenario.",
//                   };
//             break;
//           case "3. AI extraction complete":
//             evidence =
//               salesExtractedCount > 0
//                 ? {
//                     status: "detected",
//                     summary: `${salesExtractedCount} sales documents extracted`,
//                     detail: "The AI extraction path has run at least once.",
//                     autoCheck: true,
//                   }
//                 : {
//                     status: "missing",
//                     summary: "No sales document has been extracted yet",
//                     detail: "Run AI extraction and confirm structured fields appear on the detail page.",
//                   };
//             break;
//           case "4. Business assignment confirmed":
//             evidence =
//               salesBusinessConfirmedCount > 0
//                 ? {
//                     status: "detected",
//                     summary: `${salesBusinessConfirmedCount} sales documents have a confirmed target`,
//                     detail: "A Customer Invoice business assignment has been confirmed before.",
//                     autoCheck: true,
//                   }
//                 : {
//                     status: "missing",
//                     summary: "No sales document has a confirmed business assignment",
//                     detail: "Confirm the customer and target object in the queue or document detail.",
//                   };
//             break;
//           case "5. Normal policy check":
//             evidence = {
//               status: "config",
//               summary: "Current normal-document policy is loaded",
//               detail: "The policy appears on the launchpad, settings, and playbook; you still observe whether normal sales documents follow it.",
//             };
//             break;
//           case "6. High-risk policy check":
//             evidence = {
//               status: "config",
//               summary: "Current high-risk policy is loaded",
//               detail: "You still observe whether high-risk sales documents enter accountant or customer confirmation.",
//             };
//             break;
//           case "7. Customer confirmation path":
//             evidence =
//               salesCustomerSentCount > 0 || salesCustomerDecidedCount > 0
//                 ? {
//                     status: "detected",
//                     summary: `Customer confirmation seen: ${salesCustomerSentCount} sent, ${salesCustomerDecidedCount} decided`,
//                     detail: "The sales customer confirmation path has been used.",
//                     autoCheck: salesCustomerSentCount > 0,
//                   }
//                 : {
//                     status: "missing",
//                     summary: "No sales customer confirmation evidence yet",
//                     detail: "Start a customer confirmation and send at least one email.",
//                   };
//             break;
//           case "8. SQL result check":
//             evidence =
//               salesSyncedCount > 0
//                 ? {
//                     status: "detected",
//                     summary: `${salesSyncedCount} sales documents synced successfully`,
//                     detail: "You can view the Customer Invoice result on sync jobs and the document detail.",
//                     autoCheck: true,
//                   }
//                 : {
//                     status: "missing",
//                     summary: "No successful sales sync yet",
//                     detail: "Post at least one document to Customer Invoice successfully.",
//                   };
//             break;
//           case "9. Failure repair check":
//             evidence =
//               salesFailedCount > 0 || syncErrorCategoryCount > 0
//                 ? {
//                     status: "detected",
//                     summary: `${salesFailedCount} failed sales records, ${syncErrorCategoryCount} classified errors`,
//                     detail: "Failure samples exist, so you can verify the repair path from AI, queue, or sync jobs.",
//                   }
//                 : {
//                     status: "missing",
//                     summary: "No sales sync failure sample yet",
//                     detail: "Without a failure sample, the repair path needs a deliberate test exception.",
//                   };
//             break;
//         }
//       }
//
//       if (scenario.href === "scenarios/purchase") {
//         switch (check.step) {
//           case "1. Master data ready":
//             evidence =
//               sqlReady && supplierCount > 0 && stockCount > 0 && taxCount > 0
//                 ? {
//                     status: "detected",
//                     summary: "Purchase master data is ready",
//                     detail: `SQL verified; ${supplierCount} suppliers, ${stockCount} stock items, ${taxCount} tax codes.`,
//                     autoCheck: true,
//                   }
//                 : {
//                     status: "missing",
//                     summary: "Master data or SQL verification still missing",
//                     detail: `SQL ${sqlReady ? "verified" : "not verified"}; ${supplierCount} suppliers, ${stockCount} stock items, ${taxCount} tax codes.`,
//                   };
//             break;
//           case "2. Upload a purchase document":
//             evidence =
//               purchaseCount > 0
//                 ? {
//                     status: "detected",
//                     summary: `${purchaseCount} purchase documents detected`,
//                     detail: "Purchase documents already exist, so you can verify the purchase path.",
//                     autoCheck: true,
//                   }
//                 : {
//                     status: "missing",
//                     summary: "No purchase documents yet",
//                     detail: "Upload at least one purchase document before checking the Purchase scenario.",
//                   };
//             break;
//           case "3. AI extraction complete":
//             evidence =
//               purchaseExtractedCount > 0
//                 ? {
//                     status: "detected",
//                     summary: `${purchaseExtractedCount} purchase documents extracted`,
//                     detail: "The purchase AI extraction path has run.",
//                     autoCheck: true,
//                   }
//                 : {
//                     status: "missing",
//                     summary: "No purchase document has been extracted yet",
//                     detail: "Run AI extraction on a purchase document.",
//                   };
//             break;
//           case "4. Business assignment confirmed":
//             evidence =
//               purchaseBusinessConfirmedCount > 0
//                 ? {
//                     status: "detected",
//                     summary: `${purchaseBusinessConfirmedCount} purchase documents have a confirmed target`,
//                     detail: "A Supplier Invoice business assignment has been confirmed before.",
//                     autoCheck: true,
//                   }
//                 : {
//                     status: "missing",
//                     summary: "No purchase document has a confirmed business assignment",
//                     detail: "Confirm the supplier and target object in the queue or document detail.",
//                   };
//             break;
//           case "5. Normal policy check":
//             evidence = {
//               status: "config",
//               summary: "Current normal-document policy is loaded",
//               detail: "You still observe whether normal purchase documents follow accountant confirmation or auto-sync.",
//             };
//             break;
//           case "6. High-risk policy check":
//             evidence = {
//               status: "config",
//               summary: "Current high-risk policy is loaded",
//               detail: "You still observe whether high-risk purchase documents enter accountant or customer confirmation.",
//             };
//             break;
//           case "7. SQL result check":
//             evidence =
//               purchaseSyncedCount > 0
//                 ? {
//                     status: "detected",
//                     summary: `${purchaseSyncedCount} purchase documents synced successfully`,
//                     detail: "You can view the Supplier Invoice result on sync jobs and the document detail.",
//                     autoCheck: true,
//                   }
//                 : {
//                     status: "missing",
//                     summary: "No successful purchase sync yet",
//                     detail: "Post at least one document to Supplier Invoice successfully.",
//                   };
//             break;
//           case "8. Failure repair check":
//             evidence =
//               purchaseFailedCount > 0 || syncErrorCategoryCount > 0
//                 ? {
//                     status: "detected",
//                     summary: `${purchaseFailedCount} failed purchase records, ${syncErrorCategoryCount} classified errors`,
//                     detail: "Failure samples exist, so you can verify the repair path.",
//                   }
//                 : {
//                     status: "missing",
//                     summary: "No purchase sync failure sample yet",
//                     detail: "Without a failure sample, you need a deliberate test exception to verify repair.",
//                   };
//             break;
//         }
//       }
//
//       if (scenario.href === "scenarios/ai-ops") {
//         switch (check.step) {
//           case "1. AI Q&A entry point":
//             evidence =
//               aiSessionCount > 0 && aiCitationMessageCount > 0
//                 ? {
//                     status: "detected",
//                     summary: `${aiSessionCount} AI sessions, ${aiCitationMessageCount} answers with citations`,
//                     detail: "The AI Operations Q&A has run at least once.",
//                     autoCheck: true,
//                   }
//                 : {
//                     status: "missing",
//                     summary: "Not enough AI Q&A evidence yet",
//                     detail: "Ask a question in the AI workbench and generate an answer with citations.",
//                   };
//             break;
//           case "2. Evidence cards are actionable":
//             evidence =
//               aiCitationMessageCount > 0
//                 ? {
//                     status: "detected",
//                     summary: `${aiCitationMessageCount} answers with citations`,
//                     detail: "Evidence cards have been generated; click one action to confirm they're actionable.",
//                   }
//                 : {
//                     status: "missing",
//                     summary: "No evidence card sample yet",
//                     detail: "Ask a business question with citations in the AI workbench first.",
//                   };
//             break;
//           case "3. Receipt and next step":
//             evidence =
//               salesCustomerSentCount +
//                 salesSyncedCount +
//                 purchaseSyncedCount >
//               0
//                 ? {
//                     status: "detected",
//                     summary: "Data samples exist for post-action receipts",
//                     detail: "Run one action in an AI evidence card to watch the receipt, next-step button, and back-to-context button.",
//                   }
//                 : {
//                     status: "missing",
//                     summary: "Not enough action samples yet",
//                     detail: "Run one send-email, confirm, or sync action from an AI card first.",
//                   };
//             break;
//           case "4. Readable error labels":
//             evidence =
//               syncErrorCategoryCount > 0 || deliveryFailureCount > 0
//                 ? {
//                     status: "detected",
//                     summary: `${syncErrorCategoryCount} SQL error categories, ${deliveryFailureCount} email failures`,
//                     detail: "Business-friendly error labels exist to check.",
//                     autoCheck: true,
//                   }
//                 : {
//                     status: "missing",
//                     summary: "No error-label sample yet",
//                     detail: "Create one email or SQL sync failure before checking this part.",
//                   };
//             break;
//           case "5. Exception repair path":
//             evidence =
//               syncErrorCategoryCount > 0 || deliveryFailureCount > 0
//                 ? {
//                     status: "config",
//                     summary: "Exception samples exist; verify the repair path manually",
//                     detail: "Click a repair entry point from an AI evidence card and confirm you return to the original AI context.",
//                   }
//                 : {
//                     status: "missing",
//                     summary: "No exception sample yet",
//                     detail: "Without an exception sample, the repair path can't be proven automatically.",
//                   };
//             break;
//           case "6. Queue and sync jobs together":
//             evidence =
//               pendingReviewCount > 0 || salesFailedCount + purchaseFailedCount > 0
//                 ? {
//                     status: "detected",
//                     summary: `${pendingReviewCount} pending documents, ${salesFailedCount + purchaseFailedCount} failed`,
//                     detail: "Enough samples exist to take an AI issue to the confirmation queue or sync jobs.",
//                   }
//                 : {
//                     status: "missing",
//                     summary: "No clear pending or failed sample",
//                     detail: "Prepare a pending or failed document before checking the AI-to-handling linkage.",
//                   };
//             break;
//           case "7. Launchpad linkage":
//             evidence =
//               salesCount + purchaseCount > 0
//                 ? {
//                     status: "detected",
//                     summary: `${salesCount + purchaseCount} documents on the launchpad`,
//                     detail: "After clearing exceptions, return to the launchpad to watch the overview and key exception counts change.",
//                   }
//                 : {
//                     status: "missing",
//                     summary: "Not enough launchpad document samples yet",
//                     detail: "Upload documents and create some pending states before checking launchpad linkage.",
//                   };
//             break;
//         }
//       }
//
//       return {
//         ...check,
//         evidence,
//       };
//     }),
//   }));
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
//             <div className={eyebrowClass}>System blueprint</div>
//             <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground">
//               How the finance system fits together
//             </h1>
//             <p className="mt-3 max-w-4xl text-sm leading-6 text-muted-foreground">
//               A business-readable map of the pages, document lifecycle, data model, and SQL mapping — plus a hands-on acceptance checklist you can run without reading any code.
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
//               href={`${financeBase}/scenarios/sales`}
//               className="inline-flex h-9 items-center rounded-md border border-input bg-card px-3 text-[13px] font-medium text-foreground transition hover:bg-muted"
//             >
//               Scenario playbook
//             </Link>
//             <Link
//               href={`${financeBase}/ai`}
//               className="inline-flex h-9 items-center rounded-md bg-primary px-3 text-[13px] font-medium text-primary-foreground transition hover:bg-primary/90"
//             >
//               Open AI workbench
//             </Link>
//           </div>
//         </div>
//       </section>
//
//       {/* Scenario cards */}
//       <section className="grid gap-4 xl:grid-cols-3">
//         {scenarioCards.map((scenario) => (
//           <article key={scenario.key} className={cardClass}>
//             <div className={eyebrowClass}>{scenario.title}</div>
//             <h2 className="mt-1 text-sm font-semibold text-foreground">
//               {scenario.subtitle}
//             </h2>
//             <p className="mt-2 text-[13px] leading-6 text-muted-foreground">
//               {scenario.summary}
//             </p>
//             <div className="mt-3 space-y-1.5">
//               {scenario.pages.map((item) => (
//                 <div
//                   key={item}
//                   className="rounded-md border border-border bg-muted/40 px-3 py-1.5 text-[12.5px] text-muted-foreground"
//                 >
//                   {item}
//                 </div>
//               ))}
//             </div>
//             <Link
//               href={`${financeBase}/${scenario.href}`}
//               className="mt-3 inline-flex items-center rounded-md border border-input bg-card px-3 py-2 text-[13px] font-medium text-foreground transition hover:bg-muted"
//             >
//               Open this scenario playbook
//             </Link>
//           </article>
//         ))}
//       </section>
//
//       {/* Pages + lifecycle + data model */}
//       <section className="grid gap-5 xl:grid-cols-3">
//         <article className={cardClass}>
//           <div className={eyebrowClass}>Pages</div>
//           <h2 className={headingClass}>What each page does</h2>
//           <div className="mt-3 divide-y divide-border">
//             {pageMap.map((page) => (
//               <div key={page.title} className="py-2.5 first:pt-0 last:pb-0">
//                 <div className="text-[13px] font-semibold text-foreground">
//                   {page.title}
//                 </div>
//                 <div className="mt-0.5 text-[12.5px] leading-5 text-muted-foreground">
//                   {page.summary}
//                 </div>
//               </div>
//             ))}
//           </div>
//         </article>
//
//         <article className={cardClass}>
//           <div className={eyebrowClass}>Document lifecycle</div>
//           <h2 className={headingClass}>How a document moves</h2>
//           <div className="mt-3 flex flex-col items-stretch gap-0">
//             {documentLifecycle.map((node, index) => (
//               <div key={node.step}>
//                 <div
//                   className={`flex items-center gap-2.5 rounded-md border px-3 py-2 text-[13px] font-medium ${
//                     node.gate
//                       ? "border-accent-border bg-accent text-accent-foreground"
//                       : "border-border bg-muted/40 text-foreground"
//                   }`}
//                 >
//                   <span
//                     className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
//                       node.gate
//                         ? "bg-accent-foreground/10 text-accent-foreground"
//                         : "bg-accent text-accent-foreground"
//                     }`}
//                   >
//                     {node.step}
//                   </span>
//                   {node.label}
//                   {node.gate ? (
//                     <span className="ml-auto text-[11px] font-semibold uppercase tracking-[0.04em]">
//                       Control gate
//                     </span>
//                   ) : null}
//                 </div>
//                 {index < documentLifecycle.length - 1 ? (
//                   <div className="mx-auto h-3 w-px bg-border" />
//                 ) : null}
//               </div>
//             ))}
//           </div>
//           <p className="mt-3 text-[12px] leading-5 text-muted-foreground">
//             The control gate is the checkpoint: a person verifies the document before it can post. Nothing syncs without passing it.
//           </p>
//         </article>
//
//         <article className={cardClass}>
//           <div className={eyebrowClass}>Data model</div>
//           <h2 className={headingClass}>The core objects</h2>
//           <div className="mt-3 flex flex-col gap-2.5">
//             {dataModel.map((entity) => (
//               <div key={entity.name}>
//                 <div className="rounded-md border border-border bg-muted/40 px-3 py-2.5">
//                   <div className="text-[13px] font-semibold text-foreground">
//                     {entity.name}
//                   </div>
//                   <div className="mt-0.5 text-[12.5px] leading-5 text-muted-foreground">
//                     {entity.desc}
//                   </div>
//                 </div>
//                 {entity.relation ? (
//                   <div className="py-1 text-center text-[11.5px] text-muted-foreground">
//                     {entity.relation}
//                   </div>
//                 ) : null}
//               </div>
//             ))}
//           </div>
//         </article>
//       </section>
//
//       {/* Status flow + data mapping */}
//       <section className="grid gap-5 xl:grid-cols-[0.9fr_1.1fr]">
//         <article className={cardClass}>
//           <div className={eyebrowClass}>Status flow</div>
//           <h2 className={headingClass}>What each status means</h2>
//           <div className="mt-3 space-y-2.5">
//             {statusFlow.map((state) => (
//               <div
//                 key={state.label}
//                 className="rounded-md border border-border bg-muted/40 px-4 py-3"
//               >
//                 <span
//                   className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${TONE_CLASS[state.tone]}`}
//                 >
//                   <span className="h-1.5 w-1.5 rounded-full bg-current" />
//                   {state.label}
//                 </span>
//                 <div className="mt-1.5 text-[12.5px] leading-5 text-muted-foreground">
//                   {state.meaning}
//                 </div>
//               </div>
//             ))}
//           </div>
//         </article>
//
//         <article className={cardClass}>
//           <div className={eyebrowClass}>Data mapping</div>
//           <h2 className={headingClass}>How SQL fields and workspace objects line up</h2>
//           <div className="mt-3 space-y-3">
//             {dataMapping.map((group) => (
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
//       </section>
//
//       {/* Acceptance checklist */}
//       <section className={cardClass}>
//         <div className={eyebrowClass}>Acceptance checklist</div>
//         <h2 className={headingClass}>Verify each scenario step by step</h2>
//         <p className="mt-2 max-w-4xl text-sm leading-6 text-muted-foreground">
//           A hands-on check for non-technical users. No code needed — click through the pages, watch the statuses and results, and confirm the system runs end to end.
//         </p>
//         <ScenarioAcceptanceChecklists
//           workspaceSlug={workspaceSlug}
//           financeBase={financeBase}
//           scenarios={scenarioAcceptancePanels}
//         />
//       </section>
//
//       {/* Implementation order */}
//       <section className={cardClass}>
//         <div className={eyebrowClass}>Suggested order</div>
//         <h2 className={headingClass}>If you roll this out step by step</h2>
//         <div className="mt-3 grid gap-3 xl:grid-cols-5">
//           {implementationOrder.map((item, index) => (
//             <div
//               key={item}
//               className="rounded-md border border-border bg-muted/40 px-4 py-3 text-[12.5px] leading-6 text-muted-foreground"
//             >
//               <div className="text-[11px] font-bold tracking-wide text-muted-foreground">
//                 STEP {String(index + 1).padStart(2, "0")}
//               </div>
//               <div className="mt-1.5 text-foreground">{item}</div>
//             </div>
//           ))}
//         </div>
//       </section>
//     </div>
//   );
// }
