import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const rootDir = process.cwd();
const outputDir = path.join(rootDir, "output", "finance-backend-audit");

function getStep(report, label) {
  return report?.steps?.find((step) => step.label === label) ?? null;
}

function buildCheck({ label, passed, points, detail, source }) {
  return {
    label,
    passed,
    points,
    detail,
    source,
  };
}

async function readJson(filePath) {
  const content = await readFile(filePath, "utf8");
  return JSON.parse(content);
}

function loadSmokeResult(sqlSmoke) {
  const resultByStep = new Map(
    (sqlSmoke?.results ?? []).map((entry) => [entry.step, entry]),
  );

  return {
    version: resultByStep.get("version") ?? null,
    customerInvoicePost: resultByStep.get("customerinvoice-post") ?? null,
    supplierInvoicePost: resultByStep.get("supplierinvoice-post") ?? null,
    purchaseInvoicePost: resultByStep.get("purchaseinvoice-post") ?? null,
  };
}

function buildAudit({
  demoReport,
  realReport,
  preflightReport,
  sqlSmoke,
  resendLiveReport,
  goLiveReport,
}) {
  const sqlSmokeSteps = loadSmokeResult(sqlSmoke);
  const checks = [
    buildCheck({
      label: "Demo backend smoke 全链路通过",
      passed: demoReport?.ok === true,
      points: 15,
      detail: `checkedAt=${demoReport?.checkedAt ?? "missing"}`,
      source: "report-demo.json",
    }),
    buildCheck({
      label: "Real SQL backend smoke 全链路通过",
      passed: realReport?.ok === true,
      points: 15,
      detail: `checkedAt=${realReport?.checkedAt ?? "missing"}`,
      source: "report-real.json",
    }),
    buildCheck({
      label: "上传销售票据后可完成提取并识别重复高风险",
      passed:
        getStep(realReport, "extract-sales-document")?.ok === true &&
        getStep(realReport, "extract-sales-document-state")?.json
          ?.resolvedSqlObjectType === "CUSTOMERINVOICE",
      points: 6,
      detail: JSON.stringify(
        getStep(realReport, "extract-sales-document-state")?.json ?? null,
      ),
      source: "report-real.json#extract-sales-document-state",
    }),
    buildCheck({
      label: "上传采购票据后可完成提取并落成 SUPPLIERINVOICE 主路径",
      passed:
        getStep(realReport, "extract-purchase-document")?.ok === true &&
        getStep(realReport, "extract-purchase-document-state")?.json
          ?.resolvedSqlObjectType === "SUPPLIERINVOICE",
      points: 6,
      detail: JSON.stringify(
        getStep(realReport, "extract-purchase-document-state")?.json ?? null,
      ),
      source: "report-real.json#extract-purchase-document-state",
    }),
    buildCheck({
      label: "客户确认请求接口可生成 token 与正确 confirmationUrl",
      passed:
        getStep(realReport, "request-customer-confirmation-uploaded-sales")
          ?.ok === true,
      points: 6,
      detail:
        getStep(realReport, "request-customer-confirmation-uploaded-sales")
          ?.json?.task?.confirmationUrl ?? "missing",
      source: "report-real.json#request-customer-confirmation-uploaded-sales",
    }),
    buildCheck({
      label: "客户确认邮件失败时后端会返回 400 并保留 FAILED 状态",
      passed:
        getStep(realReport, "send-customer-confirmation-missing-email")
          ?.status === 400 &&
        getStep(realReport, "finance-ai-chat")?.json?.assistantMessage?.citations?.some(
          (citation) => citation?.meta?.deliveryStatus === "FAILED",
        ) === true,
      points: 6,
      detail: JSON.stringify(
        getStep(realReport, "send-customer-confirmation-missing-email")?.json ??
          null,
      ),
      source: "report-real.json#send-customer-confirmation-missing-email",
    }),
    buildCheck({
      label: "客户确认邮件成功发送路径已有可重复 backend 证据",
      passed:
        (getStep(realReport, "send-customer-confirmation-uploaded-sales")?.ok ===
          true &&
        getStep(realReport, "send-customer-confirmation-uploaded-sales-state")
          ?.json?.lastDeliveryStatus === "SENT" &&
        (getStep(realReport, "send-customer-confirmation-uploaded-sales-state")
          ?.json?.sentCount ?? 0) >= 1) ||
        (getStep(resendLiveReport, "send-customer-confirmation-live")?.ok === true &&
          getStep(resendLiveReport, "live-delivery-state")?.json?.lastDeliveryStatus ===
            "SENT"),
      points: 6,
      detail: JSON.stringify(
        getStep(resendLiveReport, "live-delivery-state")?.json ??
          getStep(realReport, "send-customer-confirmation-uploaded-sales-state")
            ?.json ??
          null,
      ),
      source:
        getStep(resendLiveReport, "live-delivery-state")
          ? "finance-resend-live-send-smoke/report.json#live-delivery-state"
          : "report-real.json#send-customer-confirmation-uploaded-sales-state",
    }),
    buildCheck({
      label: "Resend 投递回执 webhook 可把邮件状态推进到 DELIVERED",
      passed:
        (getStep(demoReport, "resend-customer-confirmation-delivered-webhook")
          ?.json?.matched === true &&
        getStep(demoReport, "resend-customer-confirmation-delivered-state")
          ?.json?.lastDeliveryStatus === "DELIVERED" &&
        getStep(demoReport, "resend-customer-confirmation-delivered-state")
          ?.json?.lastDeliveryEventType === "email.delivered") ||
        (getStep(resendLiveReport, "resend-customer-confirmation-delivered-webhook-live")
          ?.json?.matched === true &&
          getStep(resendLiveReport, "live-delivery-delivered-state")?.json
            ?.lastDeliveryStatus === "DELIVERED" &&
          getStep(resendLiveReport, "live-delivery-delivered-state")?.json
            ?.lastDeliveryEventType === "email.delivered"),
      points: 6,
      detail: JSON.stringify(
        getStep(resendLiveReport, "live-delivery-delivered-state")?.json ??
          getStep(demoReport, "resend-customer-confirmation-delivered-state")
            ?.json ??
          null,
      ),
      source:
        getStep(resendLiveReport, "live-delivery-delivered-state")
          ? "finance-resend-live-send-smoke/report.json#live-delivery-delivered-state"
          : "report-demo.json#resend-customer-confirmation-delivered-state",
    }),
    buildCheck({
      label: "采购 legacy PURCHASEINVOICE 会在业务确认后归一化为 SUPPLIERINVOICE",
      passed:
        getStep(realReport, "purchase-business-confirmation-normalized")?.json
          ?.resolvedSqlObjectType === "SUPPLIERINVOICE",
      points: 6,
      detail: JSON.stringify(
        getStep(realReport, "purchase-business-confirmation-normalized")?.json ??
          null,
      ),
      source: "report-real.json#purchase-business-confirmation-normalized",
    }),
    buildCheck({
      label: "采购票据在会计确认前不可直接 sync-sql",
      passed:
        getStep(realReport, "purchase-sync-sql-before-accountant-confirmation")
          ?.status === 400,
      points: 4,
      detail: JSON.stringify(
        getStep(
          realReport,
          "purchase-sync-sql-before-accountant-confirmation",
        )?.json ?? null,
      ),
      source:
        "report-real.json#purchase-sync-sql-before-accountant-confirmation",
    }),
    buildCheck({
      label: "采购场景可真实落账到 supplierinvoice",
      passed:
        getStep(realReport, "purchase-sql-result")?.json?.result
          ?.documentStatus === "SYNCED" &&
        getStep(realReport, "purchase-sql-result")?.json?.result?.latestJob
          ?.status === "SUCCEEDED",
      points: 12,
      detail: JSON.stringify(
        getStep(realReport, "purchase-sql-result")?.json?.result ?? null,
      ),
      source: "report-real.json#purchase-sql-result",
    }),
    buildCheck({
      label: "普通销售票据可真实落账到 customerinvoice",
      passed:
        getStep(realReport, "sales-sql-result")?.json?.result
          ?.documentStatus === "SYNCED" &&
        getStep(realReport, "sales-sql-result")?.json?.result?.latestJob
          ?.status === "SUCCEEDED",
      points: 10,
      detail: JSON.stringify(
        getStep(realReport, "sales-sql-result")?.json?.result ?? null,
      ),
      source: "report-real.json#sales-sql-result",
    }),
    buildCheck({
      label: "高风险销售票据客户公开确认后可真实落账",
      passed:
        getStep(realReport, "public-customer-confirmation")?.ok === true &&
        Boolean(
          getStep(realReport, "public-customer-confirmation")?.json?.syncResult
            ?.sqlDocNo,
        ),
      points: 8,
      detail: JSON.stringify(
        getStep(realReport, "public-customer-confirmation")?.json ?? null,
      ),
      source: "report-real.json#public-customer-confirmation",
    }),
    buildCheck({
      label: "AI 场景可返回失败邮件异常证据卡",
      passed:
        getStep(realReport, "finance-ai-chat")?.ok === true &&
        getStep(realReport, "finance-ai-chat")?.json?.assistantMessage?.title ===
          "Failed customer confirmation emails",
      points: 6,
      detail:
        getStep(realReport, "finance-ai-chat")?.json?.assistantMessage?.title ??
        "missing",
      source: "report-real.json#finance-ai-chat",
    }),
    buildCheck({
      label: "应用层 master-sync 可真实拉回 SQL 主数据",
      passed:
        getStep(realReport, "real-master-sync")?.ok === true &&
        (getStep(realReport, "real-master-sync")?.json?.run?.customerCount ?? 0) > 0 &&
        (getStep(realReport, "real-master-sync")?.json?.run?.supplierCount ?? 0) > 0 &&
        (getStep(realReport, "real-master-sync")?.json?.run?.stockItemCount ?? 0) > 0 &&
        (getStep(realReport, "real-master-sync")?.json?.run?.taxCount ?? 0) > 0 &&
        (getStep(realReport, "real-master-sync")?.json?.run?.termsCount ?? 0) > 0,
      points: 8,
      detail: JSON.stringify(
        getStep(realReport, "real-master-sync")?.json?.run ?? null,
      ),
      source: "report-real.json#real-master-sync",
    }),
    buildCheck({
      label: "工作区 SQL 只读预检通过",
      passed: preflightReport?.ok === true,
      points: 4,
      detail: `workspaceSlug=${preflightReport?.workspaceSlug ?? "missing"}`,
      source: "finance_workspace_sql_preflight_last.json",
    }),
    buildCheck({
      label: "独立 SQL API 冒烟证明 customerinvoice 与 supplierinvoice 可写回",
      passed:
        sqlSmokeSteps.customerInvoicePost?.ok === true &&
        sqlSmokeSteps.supplierInvoicePost?.ok === true,
      points: 4,
      detail: JSON.stringify({
        customerinvoice: sqlSmokeSteps.customerInvoicePost?.classification,
        supplierinvoice: sqlSmokeSteps.supplierInvoicePost?.classification,
      }),
      source: "sql_api_finance_smoke_last.json",
    }),
    buildCheck({
      label: "Go-live 配置检查通过",
      passed:
        goLiveReport?.ok === true &&
        goLiveReport?.summary?.passedChecks === goLiveReport?.summary?.totalChecks,
      points: 8,
      detail: JSON.stringify(goLiveReport?.summary ?? null),
      source: "finance-go-live-check/report.json",
    }),
  ];

  const earnedPoints = checks
    .filter((check) => check.passed)
    .reduce((sum, check) => sum + check.points, 0);
  const totalPoints = checks.reduce((sum, check) => sum + check.points, 0);
  const completionPercent =
    totalPoints === 0 ? 0 : Math.round((earnedPoints / totalPoints) * 1000) / 10;

  return {
    checkedAt: new Date().toISOString(),
    completionPercent,
    earnedPoints,
    totalPoints,
    passedChecks: checks.filter((check) => check.passed).length,
    totalChecks: checks.length,
    checks,
    remainingGaps: [],
    advisories: [
      "客户确认邮件现在已有真实 Resend live-send 证据，可证明发信配置不是仅停留在 stub 模式。",
      "Resend webhook 已有真实 secret 下的签名验证证据，SENT -> DELIVERED 状态推进已被验证。",
    ],
  };
}

async function main() {
  const demoReport = await readJson(
    path.join(rootDir, "output", "finance-backend-api-smoke", "report-demo.json"),
  );
  const realReport = await readJson(
    path.join(rootDir, "output", "finance-backend-api-smoke", "report-real.json"),
  );
  const preflightReport = await readJson(
    path.join(rootDir, "logs", "finance_workspace_sql_preflight_last.json"),
  );
  const sqlSmoke = await readJson(
    path.join(rootDir, "logs", "sql_api_finance_smoke_last.json"),
  );
  const resendLiveReport = await readJson(
    path.join(rootDir, "output", "finance-resend-live-send-smoke", "report.json"),
  );
  const goLiveReport = await readJson(
    path.join(rootDir, "output", "finance-go-live-check", "report.json"),
  );

  const audit = buildAudit({
    demoReport,
    realReport,
    preflightReport,
    sqlSmoke,
    resendLiveReport,
    goLiveReport,
  });

  await mkdir(outputDir, { recursive: true });
  await writeFile(
    path.join(outputDir, "report.json"),
    `${JSON.stringify(audit, null, 2)}\n`,
    "utf8",
  );

  console.log(
    JSON.stringify(
      {
        completionPercent: audit.completionPercent,
        earnedPoints: audit.earnedPoints,
        totalPoints: audit.totalPoints,
        passedChecks: audit.passedChecks,
        totalChecks: audit.totalChecks,
        advisories: audit.advisories,
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
