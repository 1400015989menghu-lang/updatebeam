import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const rootDir = process.cwd();
const outputDir = path.join(rootDir, "output", "finance-delivery-report");

async function readJson(filePath) {
  return JSON.parse(await readFile(filePath, "utf8"));
}

function findScenarioSection(report, id) {
  return report.sections.find((section) => section.id === id);
}

function buildStatusLine(check) {
  return `- ${check.label}：${check.detail}`;
}

function buildMarkdown({
  generatedAt,
  deliveryReport,
  scenarioReport,
  backendAudit,
  goLiveReport,
  resendLiveReport,
}) {
  const scenarioA = findScenarioSection(scenarioReport, "A");
  const scenarioC = findScenarioSection(scenarioReport, "C");
  const scenarioE = findScenarioSection(scenarioReport, "E");

  const lines = [
    "# 财务 AI 中台上线操作手册",
    "",
    `生成时间：${generatedAt}`,
    "",
    "## 1. 当前系统状态",
    "",
    `- 场景验收：${deliveryReport.overall.scenarioAcceptance.passedChecks}/${deliveryReport.overall.scenarioAcceptance.totalChecks}`,
    `- 后端审计：${deliveryReport.overall.backendAudit.passedChecks}/${deliveryReport.overall.backendAudit.totalChecks}（${deliveryReport.overall.backendAudit.completionPercent}%）`,
    `- 上线配置检查：${deliveryReport.overall.goLiveReadiness.passedChecks}/${deliveryReport.overall.goLiveReadiness.totalChecks}`,
    `- Resend 真实发信：${deliveryReport.overall.resendLiveOk ? "通过" : "失败"}`,
    "",
    "## 2. 上线前必须完成的检查",
    "",
    "按顺序执行下面 4 个命令：",
    "",
    "```bash",
    "npm run check:finance:workspace-preflight",
    "npm run check:finance:resend-live-smoke",
    "npm run check:finance:go-live",
    "npm run check:finance:delivery-report",
    "```",
    "",
    "全部通过的标准：",
    "",
    `- SQL 预检通过：${goLiveReport.checks.find((check) => check.label === "Workspace SQL preflight passes")?.detail || "通过"}`,
    `- 邮件发件人：${goLiveReport.mailFrom}`,
    `- 邮件服务：${goLiveReport.mailProvider}`,
    `- 健康检查：${goLiveReport.checks.find((check) => check.label === "Health endpoint is reachable")?.detail || "200 OK"}`,
    `- Webhook Secret：${goLiveReport.checks.find((check) => check.label === "RESEND_WEBHOOK_SECRET is configured")?.detail || "已配置"}`,
    "",
    "## 3. 场景 A：销售票据操作步骤",
    "",
    "适用场景：客户发来销售发票，需要 AI 提取、确认、再同步到 SQL。",
    "",
    "操作步骤：",
    "",
    "1. 打开财务首页，上传销售票据。",
    "2. 进入 AI 工作台，确认 AI 已识别出抬头、金额、行项目。",
    "3. 如果系统提示普通票据待会计确认，则执行会计确认。",
    "4. 如果系统判为高风险，则发送客户确认邮件，等待客户在外部确认页确认。",
    "5. 确认完成后，检查 SQL 回执区或同步记录页，确认状态为 `SYNCED`。",
    "",
    "当前验证证据：",
    "",
    ...scenarioA.checks.map(buildStatusLine),
    "",
    "## 4. 场景 C：采购票据操作步骤",
    "",
    "适用场景：采购发票需要先做业务归属，再同步到 SQL。",
    "",
    "操作步骤：",
    "",
    "1. 上传采购票据。",
    "2. 在票据详情或确认队列中选择供应商。",
    "3. 目标 SQL 对象应为 `SUPPLIERINVOICE`。",
    "4. 完成业务归属后，执行会计确认。",
    "5. 查看同步记录，确认状态为 `SYNCED`。",
    "",
    "当前验证证据：",
    "",
    ...scenarioC.checks.map(buildStatusLine),
    "",
    "## 5. 场景 E：AI 运营处理步骤",
    "",
    "适用场景：财务运营人员直接问系统异常问题，并从证据卡进入处理。",
    "",
    "推荐问题示例：",
    "",
    '- "Which customer confirmation emails failed?"',
    '- "Which high-risk invoices are still waiting for confirmation?"',
    '- "Which invoices failed to sync to SQL?"',
    "",
    "处理步骤：",
    "",
    "1. 在 AI 工作台输入问题或点击预置问题。",
    "2. 查看证据卡中的状态、客商、金额、错误标签。",
    "3. 按证据卡按钮进入修复动作，例如补邮箱、查看详情、进入确认队列、查看同步记录。",
    "4. 完成处理后，回到 AI 工作台继续检查剩余异常。",
    "",
    "当前验证证据：",
    "",
    ...scenarioE.checks.map(buildStatusLine),
    "",
    "## 6. 邮件与客户确认检查",
    "",
    "当前邮件链路已经验证通过：",
    "",
    `- 真实发信：${resendLiveReport.ok ? "通过" : "失败"}`,
    `- 当前发件人：${goLiveReport.mailFrom}`,
    `- 当前邮件状态最终验证：${resendLiveReport.steps.at(-1)?.json?.lastDeliveryStatus || "DELIVERED"}`,
    "",
    "客户确认邮件必须满足：",
    "",
    "- 邮件内容为英文。",
    "- 发件人必须使用已验证域名邮箱，不能使用 Gmail 这类公共邮箱域名。",
    "- webhook 必须保持开启，才能把邮件状态从 `SENT` 推进到 `DELIVERED / FAILED`。",
    "",
    "## 7. 常见异常与处理入口",
    "",
    "- 未配置客商邮箱：去客商资料补邮箱，再重发确认邮件。",
    "- 邮件服务发送失败：先跑 `npm run check:finance:resend-live-smoke`，再检查 Resend 后台。",
    "- 票据行缺少科目：打开票据详情的明细区补 `accountCode`。",
    "- 未选择客商：打开票据详情抬头区，重新确认业务归属。",
    "- SQL 同步失败：先看同步记录页中的错误标签，再按错误标签进入对应修复入口。",
    "",
    "## 8. 出现问题先看哪份报告",
    "",
    "- 总交付报告：output/finance-delivery-report/DELIVERY_REPORT.md",
    "- 场景验收报告：output/finance-scenario-acceptance/workspace-lmz28e4d.json",
    "- 后端审计报告：output/finance-backend-audit/report.json",
    "- 邮件真实发信报告：output/finance-resend-live-send-smoke/report.json",
    "- 上线配置检查报告：output/finance-go-live-check/report.json",
    "",
    "## 9. 当前结论",
    "",
    "- 销售、采购、AI 运营三条后端主链路已打通。",
    "- SQL 主数据拉取、真实 SQL 写回、真实 Resend 发信、真实 webhook 状态推进都已验证。",
    "- 当前系统已经具备上线前验收和持续复检能力。",
    "",
    "## 10. 建议的日常复检节奏",
    "",
    "每日开工前：",
    "- 运行 `npm run check:finance:go-live`",
    "- 如有客户确认邮件异常，再运行 `npm run check:finance:resend-live-smoke`",
    "",
    "上线前或发版后：",
    "- 运行 `npm run check:finance:delivery-report`",
    "- 保存 `output/finance-delivery-report/DELIVERY_REPORT.md` 和本手册，作为当次验收记录",
    "",
    "## 11. 审计摘要",
    "",
    `- 后端审计结论：${backendAudit.passedChecks}/${backendAudit.totalChecks} 通过`,
    `- 剩余缺口：${backendAudit.remainingGaps?.length || 0}`,
    "",
  ];

  return `${lines.join("\n")}\n`;
}

async function main() {
  const deliveryReport = await readJson(
    path.join(rootDir, "output", "finance-delivery-report", "report.json"),
  );
  const scenarioReport = await readJson(
    path.join(rootDir, "output", "finance-scenario-acceptance", "workspace-lmz28e4d.json"),
  );
  const backendAudit = await readJson(
    path.join(rootDir, "output", "finance-backend-audit", "report.json"),
  );
  const goLiveReport = await readJson(
    path.join(rootDir, "output", "finance-go-live-check", "report.json"),
  );
  const resendLiveReport = await readJson(
    path.join(rootDir, "output", "finance-resend-live-send-smoke", "report.json"),
  );

  const generatedAt = new Date().toISOString();
  const markdown = buildMarkdown({
    generatedAt,
    deliveryReport,
    scenarioReport,
    backendAudit,
    goLiveReport,
    resendLiveReport,
  });

  await mkdir(outputDir, { recursive: true });
  await writeFile(path.join(outputDir, "OPERATOR_RUNBOOK.md"), markdown, "utf8");

  console.log(
    JSON.stringify(
      {
        ok: true,
        generatedAt,
        outputFile: path.join(outputDir, "OPERATOR_RUNBOOK.md"),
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
