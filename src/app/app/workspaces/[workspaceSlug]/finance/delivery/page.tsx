import { readFile } from "node:fs/promises";
import path from "node:path";

import Link from "next/link";

import { getWorkspaceAutomationPolicy } from "@/lib/finance/automation-policy";
import { prisma } from "@/lib/prisma";
import { requireWorkspaceAccess } from "@/lib/workspaces";

type JsonRecord = Record<string, unknown>;

async function readJsonSafe(filePath: string): Promise<JsonRecord | null> {
  try {
    return JSON.parse(await readFile(filePath, "utf8")) as JsonRecord;
  } catch {
    return null;
  }
}

async function readTextSafe(filePath: string): Promise<string | null> {
  try {
    return await readFile(filePath, "utf8");
  } catch {
    return null;
  }
}

function toSummaryValue(record: JsonRecord | null, pathKeys: string[], fallback = "未生成") {
  let current: unknown = record;
  for (const key of pathKeys) {
    if (!current || typeof current !== "object" || !(key in current)) {
      return fallback;
    }
    current = (current as JsonRecord)[key];
  }
  if (current === null || current === undefined) {
    return fallback;
  }
  return String(current);
}

function buildReportCard(input: {
  title: string;
  description: string;
  status: string;
  pathLabel: string;
  command: string;
  anchor: string;
}) {
  return {
    ...input,
    statusBadgeClass:
      input.status === "未生成"
        ? "border-amber-200 bg-amber-100 text-amber-800"
        : "border-emerald-200 bg-emerald-100 text-emerald-800",
  };
}

function formatCount(value: number) {
  return `${value} 张`;
}

function formatMasterSyncStatusLabel(value: string | null | undefined) {
  switch (value) {
    case "RUNNING":
      return "同步中";
    case "SUCCEEDED":
      return "同步成功";
    case "FAILED":
      return "同步失败";
    default:
      return "未同步";
  }
}

function buildNormalPolicySummary(normalRequiresAccountantConfirmation: boolean) {
  return normalRequiresAccountantConfirmation
    ? "普通票据需内部会计确认后同步。"
    : "普通票据会直接自动同步。";
}

function buildHighRiskPolicySummary(input: {
  highRiskRequiresConfirmation: boolean;
  highRiskConfirmationMode: "ACCOUNTANT_ONLY" | "ACCOUNTANT_OR_CUSTOMER";
}) {
  if (!input.highRiskRequiresConfirmation) {
    return "高风险 / 高金额 / 低置信度票据也会自动同步。";
  }

  return input.highRiskConfirmationMode === "ACCOUNTANT_ONLY"
    ? "高风险 / 高金额 / 低置信度票据需会计确认后同步。"
    : "高风险 / 高金额 / 低置信度票据需客户或会计确认后同步。";
}

type ActionTone = "danger" | "warning" | "normal";

function formatDateTime(value: string | null | undefined) {
  if (!value) {
    return "未生成";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  const hours = `${date.getHours()}`.padStart(2, "0");
  const minutes = `${date.getMinutes()}`.padStart(2, "0");
  return `${month}-${day} ${hours}:${minutes}`;
}

function parseIsoDate(value: string | null | undefined) {
  if (!value) {
    return null;
  }

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export default async function FinanceDeliveryCenterPage({
  params,
}: {
  params: Promise<{ workspaceSlug: string }>;
}) {
  const { workspaceSlug } = await params;
  const access = await requireWorkspaceAccess({
    workspaceSlug,
    callbackUrl: `/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance/delivery`,
  });

  const financeBase = `/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance`;
  const rootDir = process.cwd();
  const outputDir = path.join(rootDir, "output", "finance-delivery-report");

  const deliveryReportPath = path.join(outputDir, "DELIVERY_REPORT.md");
  const runbookPath = path.join(outputDir, "OPERATOR_RUNBOOK.md");
  const checklistPath = path.join(outputDir, "LAUNCH_DAY_CHECKLIST.md");
  const deliverySummaryPath = path.join(outputDir, "report.json");
  const scenarioReportPath = path.join(
    rootDir,
    "output",
    "finance-scenario-acceptance",
    "workspace-lmz28e4d.json",
  );
  const goLiveReportPath = path.join(rootDir, "output", "finance-go-live-check", "report.json");
  const backendAuditPath = path.join(rootDir, "output", "finance-backend-audit", "report.json");
  const resendLiveReportPath = path.join(
    rootDir,
    "output",
    "finance-resend-live-send-smoke",
    "report.json",
  );

  const [deliveryMarkdown, runbookMarkdown, checklistMarkdown, deliverySummary, scenarioReport, goLiveSummary, backendAudit, resendLiveReport, policy, workspace] =
    await Promise.all([
      readTextSafe(deliveryReportPath),
      readTextSafe(runbookPath),
      readTextSafe(checklistPath),
      readJsonSafe(deliverySummaryPath),
      readJsonSafe(scenarioReportPath),
      readJsonSafe(goLiveReportPath),
      readJsonSafe(backendAuditPath),
      readJsonSafe(resendLiveReportPath),
      getWorkspaceAutomationPolicy(access.workspaceId),
      prisma.workspace.findUnique({
        where: { id: access.workspaceId },
        select: {
          financeSqlConnection: {
            select: {
              syncEnabled: true,
              lastSyncStatus: true,
            },
          },
          financeMasterSyncRuns: {
            orderBy: { startedAt: "desc" },
            take: 1,
            select: {
              status: true,
              customerCount: true,
              supplierCount: true,
              stockItemCount: true,
              taxCount: true,
              termsCount: true,
              startedAt: true,
            },
          },
          financeDocuments: {
            select: {
              documentType: true,
              status: true,
              header: {
                select: {
                  riskLevel: true,
                },
              },
              approvals: {
                where: { approvalType: "CUSTOMER" },
                orderBy: { createdAt: "desc" },
                take: 1,
                select: {
                  lastDeliveryStatus: true,
                },
              },
            },
          },
        },
      }),
    ]);

  const cards = [
    buildReportCard({
      title: "总交付报告",
      description: "看场景 A / C / E、后端审计、Resend 发信与上线配置的总结果。",
      status:
        deliveryMarkdown &&
        deliverySummary
          ? `${toSummaryValue(deliverySummary, ["overall", "backendAudit", "passedChecks"])}/${toSummaryValue(
              deliverySummary,
              ["overall", "backendAudit", "totalChecks"],
            )} 通过`
          : "未生成",
      pathLabel: "output/finance-delivery-report/DELIVERY_REPORT.md",
      command: "npm run check:finance:delivery-report",
      anchor: "delivery-report",
    }),
    buildReportCard({
      title: "操作手册",
      description: "给非技术用户的完整执行说明，覆盖场景 A、C、E 和日常复检。",
      status: runbookMarkdown ? "已生成" : "未生成",
      pathLabel: "output/finance-delivery-report/OPERATOR_RUNBOOK.md",
      command: "npm run check:finance:operator-runbook",
      anchor: "operator-runbook",
    }),
    buildReportCard({
      title: "上线当天清单",
      description: "只保留上线当天最该做的动作、通过标准和失败排查入口。",
      status: checklistMarkdown ? "已生成" : "未生成",
      pathLabel: "output/finance-delivery-report/LAUNCH_DAY_CHECKLIST.md",
      command: "npm run check:finance:launch-day-checklist",
      anchor: "launch-day-checklist",
    }),
  ];

  const goLivePassed = toSummaryValue(goLiveSummary, ["summary", "passedChecks"]);
  const goLiveTotal = toSummaryValue(goLiveSummary, ["summary", "totalChecks"]);
  const auditPassed = toSummaryValue(backendAudit, ["passedChecks"]);
  const auditTotal = toSummaryValue(backendAudit, ["totalChecks"]);
  const auditPercent = toSummaryValue(backendAudit, ["completionPercent"]);
  const deliveryGeneratedAt = formatDateTime(toSummaryValue(deliverySummary, ["generatedAt"], ""));
  const goLiveCheckedAt = formatDateTime(toSummaryValue(goLiveSummary, ["checkedAt"], ""));
  const backendCheckedAt = formatDateTime(toSummaryValue(backendAudit, ["checkedAt"], ""));
  const resendCheckedAt = formatDateTime(toSummaryValue(resendLiveReport, ["checkedAt"], ""));
  const deliveryGeneratedDate = parseIsoDate(toSummaryValue(deliverySummary, ["generatedAt"], ""));
  const goLiveCheckedDate = parseIsoDate(toSummaryValue(goLiveSummary, ["checkedAt"], ""));
  const backendCheckedDate = parseIsoDate(toSummaryValue(backendAudit, ["checkedAt"], ""));
  const resendCheckedDate = parseIsoDate(toSummaryValue(resendLiveReport, ["checkedAt"], ""));
  const documents = workspace?.financeDocuments || [];
  const latestMasterSync = workspace?.financeMasterSyncRuns[0] || null;
  const sqlConnection = workspace?.financeSqlConnection || null;

  const salesDocuments = documents.filter((item) => item.documentType === "SALES_RECEIVABLE");
  const purchaseDocuments = documents.filter((item) => item.documentType === "PURCHASE_INVOICE");
  const reviewStatuses = new Set([
    "REQUIRES_BUSINESS_CONFIRMATION",
    "PENDING_INTERNAL_REVIEW",
    "PENDING_CUSTOMER_CONFIRMATION",
    "APPROVED",
  ]);

  const salesPending = salesDocuments.filter((item) => reviewStatuses.has(item.status)).length;
  const salesSynced = salesDocuments.filter((item) => item.status === "SYNCED").length;
  const purchasePending = purchaseDocuments.filter((item) => reviewStatuses.has(item.status)).length;
  const purchaseSynced = purchaseDocuments.filter((item) => item.status === "SYNCED").length;
  const highRiskOpen = documents.filter(
    (item) => item.header?.riskLevel === "HIGH_RISK" && reviewStatuses.has(item.status),
  ).length;
  const mailFailures = documents.filter(
    (item) =>
      item.status === "PENDING_CUSTOMER_CONFIRMATION" &&
      item.approvals[0]?.lastDeliveryStatus === "FAILED",
  ).length;
  const syncFailures = documents.filter((item) => item.status === "SYNC_FAILED").length;

  const runtimeCards = [
    {
      title: "SQL 连接状态",
      value: sqlConnection?.syncEnabled ? "已启用" : "未启用",
      detail: `最近状态：${formatMasterSyncStatusLabel(sqlConnection?.lastSyncStatus || null)}`,
      href: `${financeBase}/../settings#finance-sql-settings`,
      actionLabel: "查看 SQL 设置",
    },
    {
      title: "最近主数据同步",
      value: latestMasterSync ? formatMasterSyncStatusLabel(latestMasterSync.status) : "未同步",
      detail: latestMasterSync
        ? `客户 ${latestMasterSync.customerCount} / 供应商 ${latestMasterSync.supplierCount} / 存货 ${latestMasterSync.stockItemCount}`
        : "还没有主数据同步记录",
      href: `${financeBase}/contacts`,
      actionLabel: "查看基础资料",
    },
    {
      title: "普通票据策略",
      value: policy.normalRequiresAccountantConfirmation ? "需会计确认" : "自动同步",
      detail: buildNormalPolicySummary(policy.normalRequiresAccountantConfirmation),
      href: `${financeBase}/../settings#finance-policy-settings`,
      actionLabel: "查看策略设置",
    },
    {
      title: "高风险票据策略",
      value: policy.highRiskRequiresConfirmation ? "需要确认" : "自动同步",
      detail: buildHighRiskPolicySummary({
        highRiskRequiresConfirmation: policy.highRiskRequiresConfirmation,
        highRiskConfirmationMode: policy.highRiskConfirmationMode,
      }),
      href: `${financeBase}/../settings#finance-policy-settings`,
      actionLabel: "查看策略设置",
    },
  ];

  const scenarioRuntimeCards = [
    {
      title: "场景 A 销售",
      summary: `待处理 ${formatCount(salesPending)}，已同步 ${formatCount(salesSynced)}`,
      detail: "重点看销售票据的会计确认、客户确认与 customerinvoice 回执。",
      href: `${financeBase}/scenarios/sales`,
      actionLabel: "打开场景 A 剧本",
    },
    {
      title: "场景 C 采购",
      summary: `待处理 ${formatCount(purchasePending)}，已同步 ${formatCount(purchaseSynced)}`,
      detail: "重点看供应商归属确认、SUPPLIERINVOICE 目标对象与同步回执。",
      href: `${financeBase}/scenarios/purchase`,
      actionLabel: "打开场景 C 剧本",
    },
    {
      title: "场景 E 运营",
      summary: `高风险待确认 ${formatCount(highRiskOpen)}，邮件失败 ${formatCount(mailFailures)}，同步失败 ${formatCount(syncFailures)}`,
      detail: "重点看 AI 证据卡、确认队列和同步失败记录的处理压力。",
      href: `${financeBase}/scenarios/ai-ops`,
      actionLabel: "打开场景 E 剧本",
    },
  ];

  const now = new Date();
  const staleThresholdMs = 24 * 60 * 60 * 1000;
  const reportFreshnessWarnings: string[] = [];
  if (!deliveryGeneratedDate || now.getTime() - deliveryGeneratedDate.getTime() > staleThresholdMs) {
    reportFreshnessWarnings.push("总交付报告不是最近 24 小时内生成的。");
  }
  if (!goLiveCheckedDate || now.getTime() - goLiveCheckedDate.getTime() > staleThresholdMs) {
    reportFreshnessWarnings.push("go-live 配置检查不是最近 24 小时内运行的。");
  }
  if (!backendCheckedDate || now.getTime() - backendCheckedDate.getTime() > staleThresholdMs) {
    reportFreshnessWarnings.push("后端审计不是最近 24 小时内运行的。");
  }
  if (!resendCheckedDate || now.getTime() - resendCheckedDate.getTime() > staleThresholdMs) {
    reportFreshnessWarnings.push("Resend 真实发信验证不是最近 24 小时内运行的。");
  }

  const scenarioAcceptancePassed =
    toSummaryValue(deliverySummary, ["overall", "scenarioAcceptance", "passedChecks"], "0") ===
    toSummaryValue(deliverySummary, ["overall", "scenarioAcceptance", "totalChecks"], "-1");
  const scenarioAcceptanceGeneratedAt = formatDateTime(
    toSummaryValue(scenarioReport, ["generatedAt"], ""),
  );
  const backendAuditPassed = auditPassed === auditTotal;
  const goLiveReady = goLivePassed === goLiveTotal;
  const resendLiveOk = Boolean(resendLiveReport?.ok);
  const criticalBlockers: string[] = [];

  if (!sqlConnection?.syncEnabled) {
    criticalBlockers.push("SQL 连接还没有启用。");
  }
  if (!latestMasterSync || latestMasterSync.status !== "SUCCEEDED") {
    criticalBlockers.push("最近一次主数据同步不是成功状态。");
  }
  if (!scenarioAcceptancePassed) {
    criticalBlockers.push("场景 A / C / E 验收还没有全部通过。");
  }
  if (!backendAuditPassed) {
    criticalBlockers.push("后端审计还没有全部通过。");
  }
  if (!goLiveReady) {
    criticalBlockers.push("go-live 配置检查还没有全部通过。");
  }
  if (!resendLiveOk) {
    criticalBlockers.push("Resend 真实发信验证还没有通过。");
  }
  criticalBlockers.push(...reportFreshnessWarnings);

  const launchReady = criticalBlockers.length === 0;
  const baseFoundationReady = Boolean(sqlConnection?.syncEnabled) && latestMasterSync?.status === "SUCCEEDED";
  const scenarioReadiness = [
    {
      title: "场景 A 销售",
      ready:
        baseFoundationReady &&
        backendAuditPassed &&
        scenarioAcceptancePassed &&
        resendLiveOk,
      verifiedAt: scenarioAcceptanceGeneratedAt,
      blockerReasons: [
        !baseFoundationReady ? "SQL 连接或主数据同步未就绪。" : null,
        !backendAuditPassed ? "后端审计未全部通过。" : null,
        !scenarioAcceptancePassed ? "场景验收未全部通过。" : null,
        !resendLiveOk ? "客户确认邮件链路未验证通过。" : null,
      ].filter(Boolean) as string[],
      detail: `当前销售待处理 ${formatCount(salesPending)}，已同步 ${formatCount(salesSynced)}。`,
      href: `${financeBase}/scenarios/sales`,
      actionLabel: "打开场景 A 剧本",
    },
    {
      title: "场景 C 采购",
      ready: baseFoundationReady && backendAuditPassed && scenarioAcceptancePassed,
      verifiedAt: scenarioAcceptanceGeneratedAt,
      blockerReasons: [
        !baseFoundationReady ? "SQL 连接或主数据同步未就绪。" : null,
        !backendAuditPassed ? "后端审计未全部通过。" : null,
        !scenarioAcceptancePassed ? "场景验收未全部通过。" : null,
      ].filter(Boolean) as string[],
      detail: `当前采购待处理 ${formatCount(purchasePending)}，已同步 ${formatCount(purchaseSynced)}。`,
      href: `${financeBase}/scenarios/purchase`,
      actionLabel: "打开场景 C 剧本",
    },
    {
      title: "场景 E 运营",
      ready:
        backendAuditPassed &&
        scenarioAcceptancePassed &&
        goLiveReady &&
        reportFreshnessWarnings.length === 0,
      verifiedAt: scenarioAcceptanceGeneratedAt,
      blockerReasons: [
        !backendAuditPassed ? "后端审计未全部通过。" : null,
        !scenarioAcceptancePassed ? "场景验收未全部通过。" : null,
        !goLiveReady ? "go-live 检查未全部通过。" : null,
        reportFreshnessWarnings.length > 0 ? "关键报告不是最近 24 小时内生成。" : null,
      ].filter(Boolean) as string[],
      detail: `当前高风险待确认 ${formatCount(highRiskOpen)}，邮件失败 ${formatCount(mailFailures)}，同步失败 ${formatCount(syncFailures)}。`,
      href: `${financeBase}/scenarios/ai-ops`,
      actionLabel: "打开场景 E 剧本",
    },
  ];
  const launchGates = [
    {
      title: "SQL 连接",
      passed: Boolean(sqlConnection?.syncEnabled),
      detail: sqlConnection?.syncEnabled ? "SQL 同步已启用。" : "SQL 同步尚未启用。",
      href: `${financeBase}/../settings#finance-sql-settings`,
      actionLabel: "去检查 SQL 设置",
    },
    {
      title: "主数据同步",
      passed: latestMasterSync?.status === "SUCCEEDED",
      detail:
        latestMasterSync?.status === "SUCCEEDED"
          ? "最近一次主数据同步成功。"
          : "最近一次主数据同步不是成功状态。",
      href: `${financeBase}/contacts`,
      actionLabel: "去看基础资料",
    },
    {
      title: "场景验收",
      passed: scenarioAcceptancePassed,
      detail: scenarioAcceptancePassed
        ? "场景 A / C / E 验收全部通过。"
        : "场景 A / C / E 还有未通过项。",
      href: `${financeBase}/delivery#delivery-report`,
      actionLabel: "查看总交付报告",
    },
    {
      title: "后端审计",
      passed: backendAuditPassed,
      detail: backendAuditPassed ? "后端审计全部通过。" : "后端审计仍有未通过项。",
      href: `${financeBase}/delivery#delivery-report`,
      actionLabel: "查看后端审计",
    },
    {
      title: "Go-Live 配置",
      passed: goLiveReady,
      detail: goLiveReady ? "go-live 配置检查全部通过。" : "go-live 配置检查仍有失败项。",
      href: `${financeBase}/delivery#launch-day-checklist`,
      actionLabel: "查看上线清单",
    },
    {
      title: "Resend 真实发信",
      passed: resendLiveOk,
      detail: resendLiveOk ? "真实发信验证通过。" : "真实发信验证未通过。",
      href: `${financeBase}/delivery#delivery-report`,
      actionLabel: "查看发信报告",
    },
    {
      title: "报告时效",
      passed: reportFreshnessWarnings.length === 0,
      detail:
        reportFreshnessWarnings.length === 0
          ? "关键报告都在最近 24 小时内生成。"
          : "存在超过 24 小时未更新的关键报告。",
      href: `${financeBase}/delivery#launch-day-checklist`,
      actionLabel: "重新核对上线清单",
    },
  ];

  const nextActions: Array<{
    title: string;
    detail: string;
    href: string;
    actionLabel: string;
    tone: ActionTone;
  }> = [];

  if (!sqlConnection?.syncEnabled) {
    nextActions.push({
      title: "先启用 SQL 连接",
      detail: "当前工作区还没有启用 SQL 同步，先去设置页完成 SQL 连接。",
      href: `${financeBase}/../settings#finance-sql-settings`,
      actionLabel: "去配置 SQL",
      tone: "warning",
    });
  } else if (!latestMasterSync || latestMasterSync.status !== "SUCCEEDED") {
    nextActions.push({
      title: "先完成基础资料同步",
      detail: "当前没有成功的主数据同步结果，先确认 customer / supplier / stock / tax / terms 已拉回中台。",
      href: `${financeBase}/contacts`,
      actionLabel: "查看基础资料",
      tone: "warning",
    });
  }

  if (mailFailures > 0) {
    nextActions.push({
      title: "优先处理客户确认邮件失败",
      detail: `当前有 ${formatCount(mailFailures)} 票据卡在客户通知失败，优先修邮箱或邮件配置。`,
      href: `${financeBase}/reviews?view=customer&delivery=failed`,
      actionLabel: "打开失败邮件队列",
      tone: "danger",
    });
  }

  if (syncFailures > 0) {
    nextActions.push({
      title: "优先处理 SQL 同步失败",
      detail: `当前有 ${formatCount(syncFailures)} 票据同步失败，优先看错误标签和回执。`,
      href: `${financeBase}/sync-jobs?status=failed`,
      actionLabel: "打开失败同步记录",
      tone: "danger",
    });
  }

  if (highRiskOpen > 0) {
    nextActions.push({
      title: "优先清理高风险待确认",
      detail: `当前有 ${formatCount(highRiskOpen)} 高风险票据仍在等待客户或会计确认。`,
      href: `${financeBase}/reviews?view=open&risk=high`,
      actionLabel: "打开高风险确认队列",
      tone: "warning",
    });
  }

  if (salesPending + purchasePending > 0) {
    nextActions.push({
      title: "继续推进待处理票据",
      detail: `当前销售待处理 ${formatCount(salesPending)}，采购待处理 ${formatCount(purchasePending)}。`,
      href: `${financeBase}/reviews?view=open`,
      actionLabel: "打开确认队列",
      tone: "normal",
    });
  }

  if (!nextActions.length) {
    nextActions.push({
      title: "当前运行态平稳",
      detail: "没有明显的高优先级堵点，可以直接复核上线当天清单或开始下一轮业务演示。",
      href: "#launch-day-checklist",
      actionLabel: "查看上线清单",
      tone: "normal",
    });
  }

  const toneClassMap: Record<ActionTone, string> = {
    danger: "border-rose-200 bg-rose-50 text-rose-900",
    warning: "border-amber-200 bg-amber-50 text-amber-900",
    normal: "border-sky-200 bg-sky-50 text-sky-900",
  };

  const reportFreshnessCards = [
    {
      title: "总交付报告",
      value: deliveryGeneratedAt,
      detail: "最近一次汇总场景验收、后端审计、Resend 与 go-live 结果的时间。",
    },
    {
      title: "后端审计",
      value: backendCheckedAt,
      detail: "最近一次后端 completion audit 的时间。",
    },
    {
      title: "上线配置检查",
      value: goLiveCheckedAt,
      detail: "最近一次 go-live 检查运行时间。",
    },
    {
      title: "Resend 真实发信",
      value: resendCheckedAt,
      detail: "最近一次真实邮件发信与 webhook 校验的时间。",
    },
  ];

  const topStatusChips = [
    {
      label: "整体上线结论",
      status: launchReady ? "READY" : "BLOCKED",
      detail: launchReady ? "今天可以上线" : "今天暂时不要上线",
      passed: launchReady,
    },
    {
      label: "场景 A",
      status: scenarioReadiness[0]?.ready ? "READY" : "NOT READY",
      detail: `最近验收：${scenarioReadiness[0]?.verifiedAt || "未生成"}`,
      passed: Boolean(scenarioReadiness[0]?.ready),
    },
    {
      label: "场景 C",
      status: scenarioReadiness[1]?.ready ? "READY" : "NOT READY",
      detail: `最近验收：${scenarioReadiness[1]?.verifiedAt || "未生成"}`,
      passed: Boolean(scenarioReadiness[1]?.ready),
    },
    {
      label: "场景 E",
      status: scenarioReadiness[2]?.ready ? "READY" : "NOT READY",
      detail: `最近验收：${scenarioReadiness[2]?.verifiedAt || "未生成"}`,
      passed: Boolean(scenarioReadiness[2]?.ready),
    },
  ];

  return (
    <div className="space-y-6">
      <section className="rounded-[1.75rem] border border-slate-200 bg-white/90 p-6 shadow-sm shadow-slate-200/50">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
              Finance Delivery Center
            </div>
            <h1 className="mt-2 text-3xl font-semibold text-slate-950">
              交付报告 / 操作手册 / 上线清单
            </h1>
            <p className="mt-3 max-w-4xl text-sm leading-7 text-slate-600">
              这里把场景 A、场景 C、场景 E 的交付证据和上线指导集中到一个地方。你以后只需要从产品里打开这里，不必再去文件系统找 Markdown 或 JSON。
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href={`${financeBase}#finance-process-overview`}
              className="rounded-full border border-slate-200 bg-slate-50 px-4 py-2 text-sm font-medium text-slate-900 transition hover:border-slate-300 hover:bg-white"
            >
              返回首页
            </Link>
            <Link
              href={`${financeBase}/blueprint`}
              className="rounded-full border border-sky-200 bg-sky-50 px-4 py-2 text-sm font-medium text-sky-900 transition hover:bg-sky-100"
            >
              查看系统蓝图
            </Link>
            <Link
              href={`${financeBase}/ai`}
              className="rounded-full border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-medium text-emerald-800 transition hover:bg-emerald-100"
            >
              打开 AI 工作台
            </Link>
          </div>
        </div>
        <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {topStatusChips.map((chip) => (
            <article
              key={chip.label}
              className={`rounded-[1rem] border px-4 py-3 ${
                chip.passed
                  ? "border-emerald-200 bg-emerald-50/80"
                  : "border-rose-200 bg-rose-50/80"
              }`}
            >
              <div className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
                {chip.label}
              </div>
              <div className="mt-2 text-lg font-semibold text-slate-950">{chip.status}</div>
              <div className="mt-1 text-sm leading-6 text-slate-700">{chip.detail}</div>
            </article>
          ))}
        </div>
        <div className="mt-5 grid gap-4 md:grid-cols-3">
          <article className="rounded-[1.15rem] border border-slate-200 bg-slate-50/80 px-4 py-4">
            <div className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
              Backend Audit
            </div>
            <div className="mt-3 text-3xl font-semibold text-slate-950">
              {auditPassed}/{auditTotal}
            </div>
            <div className="mt-2 text-sm text-slate-600">当前后端完成度 {auditPercent}%</div>
          </article>
          <article className="rounded-[1.15rem] border border-slate-200 bg-slate-50/80 px-4 py-4">
            <div className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
              Go-Live Readiness
            </div>
            <div className="mt-3 text-3xl font-semibold text-slate-950">
              {goLivePassed}/{goLiveTotal}
            </div>
            <div className="mt-2 text-sm text-slate-600">当前上线配置检查结果</div>
          </article>
          <article className="rounded-[1.15rem] border border-slate-200 bg-slate-50/80 px-4 py-4">
            <div className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
              Daily Commands
            </div>
            <div className="mt-3 space-y-1 font-mono text-xs text-slate-600">
              <div>check:finance:go-live</div>
              <div>check:finance:delivery-report</div>
              <div>check:finance:launch-day-checklist</div>
            </div>
          </article>
        </div>
      </section>

      <section
        className={`rounded-[1.75rem] border p-6 shadow-sm ${
          launchReady
            ? "border-emerald-200 bg-emerald-50/80 shadow-emerald-100"
            : "border-rose-200 bg-rose-50/80 shadow-rose-100"
        }`}
      >
        <div className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
          Launch Verdict
        </div>
        <h2 className="mt-2 text-2xl font-semibold text-slate-950">
          {launchReady ? "今天可以上线" : "今天暂时不要上线"}
        </h2>
        <p className="mt-3 max-w-4xl text-sm leading-7 text-slate-700">
          {launchReady
            ? "关键检查、场景验收、邮件链路和主数据同步都已满足上线条件。"
            : "当前仍有关键阻塞项。请先清理下面这些问题，再回到上线当天清单复核。"}
        </p>
        {criticalBlockers.length ? (
          <div className="mt-5 grid gap-3 md:grid-cols-2">
            {criticalBlockers.map((item) => (
              <div
                key={item}
                className="rounded-[1rem] border border-current/10 bg-white/70 px-4 py-3 text-sm text-slate-800"
              >
                {item}
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-5 rounded-[1rem] border border-emerald-200 bg-white/70 px-4 py-3 text-sm text-emerald-900">
            没有检测到当前阻塞项。你可以直接打开上线当天一页清单，按顺序执行最后复核。
          </div>
        )}
      </section>

      <section className="rounded-[1.75rem] border border-slate-200 bg-white/90 p-6 shadow-sm shadow-slate-200/50">
        <div className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
          Scenario Readiness
        </div>
        <h2 className="mt-2 text-2xl font-semibold text-slate-950">场景 A / C / E 当前是否可演示 / 可上线</h2>
        <p className="mt-3 text-sm leading-7 text-slate-600">
          这组卡片把总级别结论拆回到每条核心场景，帮助你判断今天到底是哪条链路还不能放心使用。
        </p>
        <div className="mt-2 text-xs text-slate-500">
          最近场景验收时间：{scenarioAcceptanceGeneratedAt}
        </div>
        <div className="mt-5 grid gap-4 xl:grid-cols-3">
          {scenarioReadiness.map((scenario) => (
            <article
              key={scenario.title}
              className={`rounded-[1.15rem] border px-4 py-4 ${
                scenario.ready
                  ? "border-emerald-200 bg-emerald-50/80"
                  : "border-amber-200 bg-amber-50/80"
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="text-sm font-semibold text-slate-950">{scenario.title}</div>
                <div
                  className={`rounded-full border px-3 py-1 text-xs font-medium ${
                    scenario.ready
                      ? "border-emerald-200 bg-white text-emerald-800"
                      : "border-amber-200 bg-white text-amber-800"
                  }`}
                >
                  {scenario.ready ? "READY" : "NOT READY"}
                </div>
              </div>
              <div className="mt-3 text-sm leading-6 text-slate-700">{scenario.detail}</div>
              <div className="mt-2 text-xs text-slate-500">
                最近验收时间：{scenario.verifiedAt || "未生成"}
              </div>
              {scenario.blockerReasons.length ? (
                <div className="mt-3 space-y-2">
                  {scenario.blockerReasons.map((reason) => (
                    <div
                      key={reason}
                      className="rounded-[0.9rem] border border-current/10 bg-white/70 px-3 py-2 text-xs text-slate-700"
                    >
                      {reason}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="mt-3 rounded-[0.9rem] border border-emerald-200 bg-white/70 px-3 py-2 text-xs text-emerald-900">
                  当前这条场景没有检测到关键阻塞项。
                </div>
              )}
              <Link
                href={scenario.href}
                className="mt-4 inline-flex rounded-full border border-current/20 bg-white/80 px-4 py-2 text-sm font-medium text-slate-900 transition hover:bg-white"
              >
                {scenario.actionLabel}
              </Link>
            </article>
          ))}
        </div>
      </section>

      <section className="rounded-[1.75rem] border border-slate-200 bg-white/90 p-6 shadow-sm shadow-slate-200/50">
        <div className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
          Launch Gates
        </div>
        <h2 className="mt-2 text-2xl font-semibold text-slate-950">上线门禁状态条</h2>
        <p className="mt-3 text-sm leading-7 text-slate-600">
          下面这些 gate 全部为通过时，才表示今天的上线条件已经完整满足。
        </p>
        <div className="mt-5 grid gap-4 xl:grid-cols-3">
          {launchGates.map((gate) => (
            <article
              key={gate.title}
              className={`rounded-[1.15rem] border px-4 py-4 ${
                gate.passed
                  ? "border-emerald-200 bg-emerald-50/80"
                  : "border-rose-200 bg-rose-50/80"
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="text-sm font-semibold text-slate-950">{gate.title}</div>
                <div
                  className={`rounded-full border px-3 py-1 text-xs font-medium ${
                    gate.passed
                      ? "border-emerald-200 bg-white text-emerald-800"
                      : "border-rose-200 bg-white text-rose-800"
                  }`}
                >
                  {gate.passed ? "PASS" : "FAIL"}
                </div>
              </div>
              <div className="mt-3 text-sm leading-6 text-slate-700">{gate.detail}</div>
              <Link
                href={gate.href}
                className="mt-4 inline-flex rounded-full border border-current/20 bg-white/80 px-4 py-2 text-sm font-medium text-slate-900 transition hover:bg-white"
              >
                {gate.actionLabel}
              </Link>
            </article>
          ))}
        </div>
      </section>

      <section className="rounded-[1.75rem] border border-slate-200 bg-white/90 p-6 shadow-sm shadow-slate-200/50">
        <div className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
          Recommended Next Actions
        </div>
        <h2 className="mt-2 text-2xl font-semibold text-slate-950">当前建议先做什么</h2>
        <div className="mt-5 grid gap-4 xl:grid-cols-2">
          {nextActions.map((item) => (
            <article
              key={item.title}
              className={`rounded-[1.15rem] border px-4 py-4 ${toneClassMap[item.tone]}`}
            >
              <div className="text-sm font-semibold">{item.title}</div>
              <div className="mt-2 text-sm leading-6 opacity-90">{item.detail}</div>
              <Link
                href={item.href}
                className="mt-4 inline-flex rounded-full border border-current/20 bg-white/80 px-4 py-2 text-sm font-medium transition hover:bg-white"
              >
                {item.actionLabel}
              </Link>
            </article>
          ))}
        </div>
      </section>

      <section className="rounded-[1.75rem] border border-slate-200 bg-white/90 p-6 shadow-sm shadow-slate-200/50">
        <div className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
          Report Freshness
        </div>
        <h2 className="mt-2 text-2xl font-semibold text-slate-950">这些报告最近什么时候生成</h2>
        <div className="mt-5 grid gap-4 xl:grid-cols-4">
          {reportFreshnessCards.map((card) => (
            <article
              key={card.title}
              className="rounded-[1.15rem] border border-slate-200 bg-slate-50/80 px-4 py-4"
            >
              <div className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
                {card.title}
              </div>
              <div className="mt-3 text-2xl font-semibold text-slate-950">{card.value}</div>
              <div className="mt-2 text-sm leading-6 text-slate-600">{card.detail}</div>
            </article>
          ))}
        </div>
      </section>

      <section className="rounded-[1.75rem] border border-slate-200 bg-white/90 p-6 shadow-sm shadow-slate-200/50">
        <div className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
          Live Runtime Snapshot
        </div>
        <h2 className="mt-2 text-2xl font-semibold text-slate-950">当前运行态总览</h2>
        <p className="mt-3 text-sm leading-7 text-slate-600">
          这不是静态验收报告，而是当前工作区此刻的策略、主数据同步状态和 A / C / E 处理压力摘要。
        </p>
        <div className="mt-5 grid gap-4 xl:grid-cols-4">
          {runtimeCards.map((card) => (
            <article
              key={card.title}
              className="rounded-[1.15rem] border border-slate-200 bg-slate-50/80 px-4 py-4"
            >
              <div className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
                {card.title}
              </div>
              <div className="mt-3 text-2xl font-semibold text-slate-950">{card.value}</div>
              <div className="mt-2 text-sm leading-6 text-slate-600">{card.detail}</div>
              <Link
                href={card.href}
                className="mt-4 inline-flex rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-900 transition hover:border-slate-300"
              >
                {card.actionLabel}
              </Link>
            </article>
          ))}
        </div>
      </section>

      <section className="rounded-[1.75rem] border border-slate-200 bg-white/90 p-6 shadow-sm shadow-slate-200/50">
        <div className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
          Live Scenario Status
        </div>
        <h2 className="mt-2 text-2xl font-semibold text-slate-950">场景 A / C / E 实时状态</h2>
        <div className="mt-5 grid gap-4 xl:grid-cols-3">
          {scenarioRuntimeCards.map((card) => (
            <article
              key={card.title}
              className="rounded-[1.15rem] border border-slate-200 bg-slate-50/80 px-4 py-4"
            >
              <div className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
                {card.title}
              </div>
              <div className="mt-3 text-lg font-semibold text-slate-950">{card.summary}</div>
              <div className="mt-2 text-sm leading-6 text-slate-600">{card.detail}</div>
              <Link
                href={card.href}
                className="mt-4 inline-flex rounded-full border border-sky-200 bg-sky-50 px-4 py-2 text-sm font-medium text-sky-900 transition hover:bg-sky-100"
              >
                {card.actionLabel}
              </Link>
            </article>
          ))}
        </div>
      </section>

      <section className="grid gap-4 xl:grid-cols-3">
        {cards.map((card) => (
          <article
            key={card.title}
            className="rounded-[1.5rem] border border-slate-200 bg-white/90 p-5 shadow-sm shadow-slate-200/50"
          >
            <div className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
              Delivery Artifact
            </div>
            <h2 className="mt-2 text-2xl font-semibold text-slate-950">{card.title}</h2>
            <p className="mt-3 text-sm leading-7 text-slate-600">{card.description}</p>
            <div
              className={`mt-4 inline-flex rounded-full border px-3 py-1 text-xs font-medium ${card.statusBadgeClass}`}
            >
              {card.status}
            </div>
            <div className="mt-4 rounded-[1rem] border border-slate-200 bg-slate-50/80 px-3 py-3 text-sm text-slate-700">
              <div className="font-medium text-slate-950">生成命令</div>
              <div className="mt-1 font-mono text-xs text-slate-600">{card.command}</div>
            </div>
            <div className="mt-3 rounded-[1rem] border border-slate-200 bg-slate-50/80 px-3 py-3 text-sm text-slate-700">
              <div className="font-medium text-slate-950">文件路径</div>
              <div className="mt-1 font-mono text-xs text-slate-600">{card.pathLabel}</div>
            </div>
            <Link
              href={`#${card.anchor}`}
              className="mt-4 inline-flex rounded-full border border-sky-200 bg-sky-50 px-4 py-2 text-sm font-medium text-sky-900 transition hover:bg-sky-100"
            >
              在本页查看
            </Link>
          </article>
        ))}
      </section>

      <section
        id="delivery-report"
        className="rounded-[1.75rem] border border-slate-200 bg-white/90 p-6 shadow-sm shadow-slate-200/50"
      >
        <div className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
          Delivery Report
        </div>
        <h2 className="mt-2 text-2xl font-semibold text-slate-950">总交付报告</h2>
        <p className="mt-3 text-sm leading-7 text-slate-600">
          汇总场景验收、后端审计、Resend 真实发信和上线配置检查的总结果。
        </p>
        {deliveryMarkdown ? (
          <pre className="mt-5 overflow-x-auto rounded-[1.15rem] border border-slate-200 bg-slate-50/80 p-4 text-xs leading-6 text-slate-700 whitespace-pre-wrap">
            {deliveryMarkdown}
          </pre>
        ) : (
          <div className="mt-5 rounded-[1.15rem] border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            当前还没有生成总交付报告。请先运行 <code>npm run check:finance:delivery-report</code>。
          </div>
        )}
      </section>

      <section
        id="operator-runbook"
        className="rounded-[1.75rem] border border-slate-200 bg-white/90 p-6 shadow-sm shadow-slate-200/50"
      >
        <div className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
          Operator Runbook
        </div>
        <h2 className="mt-2 text-2xl font-semibold text-slate-950">操作手册</h2>
        <p className="mt-3 text-sm leading-7 text-slate-600">
          面向非技术用户，按场景 A、C、E 和每日复检动作组织的完整执行手册。
        </p>
        {runbookMarkdown ? (
          <pre className="mt-5 overflow-x-auto rounded-[1.15rem] border border-slate-200 bg-slate-50/80 p-4 text-xs leading-6 text-slate-700 whitespace-pre-wrap">
            {runbookMarkdown}
          </pre>
        ) : (
          <div className="mt-5 rounded-[1.15rem] border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            当前还没有生成操作手册。请先运行 <code>npm run check:finance:operator-runbook</code>。
          </div>
        )}
      </section>

      <section
        id="launch-day-checklist"
        className="rounded-[1.75rem] border border-slate-200 bg-white/90 p-6 shadow-sm shadow-slate-200/50"
      >
        <div className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
          Launch Day Checklist
        </div>
        <h2 className="mt-2 text-2xl font-semibold text-slate-950">上线当天一页清单</h2>
        <p className="mt-3 text-sm leading-7 text-slate-600">
          只保留上线当天需要执行的动作、通过标准和失败排查入口，适合临门一脚时快速核对。
        </p>
        {checklistMarkdown ? (
          <pre className="mt-5 overflow-x-auto rounded-[1.15rem] border border-slate-200 bg-slate-50/80 p-4 text-xs leading-6 text-slate-700 whitespace-pre-wrap">
            {checklistMarkdown}
          </pre>
        ) : (
          <div className="mt-5 rounded-[1.15rem] border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            当前还没有生成上线当天清单。请先运行 <code>npm run check:finance:launch-day-checklist</code>。
          </div>
        )}
      </section>
    </div>
  );
}
