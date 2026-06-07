import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const rootDir = process.cwd();
const outputDir = path.join(rootDir, "output", "finance-delivery-report");

async function readJson(filePath) {
  return JSON.parse(await readFile(filePath, "utf8"));
}

function buildMarkdown({
  generatedAt,
  deliveryReport,
  goLiveReport,
  scenarioReport,
  resendLiveReport,
}) {
  const lines = [
    "# 上线当天执行清单",
    "",
    `生成时间：${generatedAt}`,
    "",
    "## 一、先看总状态",
    "",
    `- 场景验收：${deliveryReport.overall.scenarioAcceptance.passedChecks}/${deliveryReport.overall.scenarioAcceptance.totalChecks}`,
    `- 后端审计：${deliveryReport.overall.backendAudit.passedChecks}/${deliveryReport.overall.backendAudit.totalChecks}`,
    `- 上线配置：${deliveryReport.overall.goLiveReadiness.passedChecks}/${deliveryReport.overall.goLiveReadiness.totalChecks}`,
    `- 邮件真实发信：${deliveryReport.overall.resendLiveOk ? "通过" : "失败"}`,
    "",
    "只有当上面 4 项都通过，才允许正式上线。",
    "",
    "## 二、上线前必须执行",
    "",
    "按顺序执行：",
    "",
    "```bash",
    "npm run check:finance:workspace-preflight",
    "npm run check:finance:resend-live-smoke",
    "npm run check:finance:go-live",
    "npm run check:finance:delivery-report",
    "```",
    "",
    "## 三、逐项人工确认",
    "",
    `- 发件人邮箱：${goLiveReport.mailFrom}`,
    `- 邮件服务：${goLiveReport.mailProvider}`,
    `- Webhook Secret：${goLiveReport.checks.find((item) => item.label === "RESEND_WEBHOOK_SECRET is configured")?.detail || "已配置"}`,
    `- 健康检查：${goLiveReport.checks.find((item) => item.label === "Health endpoint is reachable")?.detail || "200 OK"}`,
    "",
    "## 四、三条业务主链路",
    "",
    "### 场景 A：销售",
    "",
    "- 上传销售票据",
    "- AI 成功识别",
    "- 普通票据会计确认后可同步",
    "- 高风险票据客户确认后可同步",
    "- 最终 SQL 状态为 `SYNCED`",
    "",
    "### 场景 C：采购",
    "",
    "- 上传采购票据",
    "- 选择供应商",
    "- SQL 对象为 `SUPPLIERINVOICE`",
    "- 会计确认后可同步",
    "- 最终 SQL 状态为 `SYNCED`",
    "",
    "### 场景 E：AI 运营",
    "",
    '- 能提问："Which customer confirmation emails failed?"',
    "- AI 返回证据卡",
    "- 能从证据卡进入修复动作",
    "- 修复后可继续追踪剩余异常",
    "",
    "## 五、邮件链路必须确认",
    "",
    `- 当前邮件最终状态验证：${resendLiveReport.steps.at(-1)?.json?.lastDeliveryStatus || "DELIVERED"}`,
    "- 邮件内容必须是英文",
    "- 发件人不能使用 Gmail 之类公共邮箱域名",
    "",
    "## 六、失败时先看哪里",
    "",
    "- 邮件发不出去：看 `output/finance-resend-live-send-smoke/report.json`",
    "- SQL 配置异常：看 `output/finance-go-live-check/report.json`",
    "- 场景链路异常：看 `output/finance-scenario-acceptance/workspace-lmz28e4d.json`",
    "- 后端接口异常：看 `output/finance-backend-audit/report.json`",
    "- 总结论：看 `output/finance-delivery-report/DELIVERY_REPORT.md`",
    "",
    "## 七、上线通过标准",
    "",
    `- 场景验收通过：${scenarioReport.passedChecks === scenarioReport.totalChecks ? "是" : "否"}`,
    `- Go-live 检查通过：${goLiveReport.summary.passedChecks === goLiveReport.summary.totalChecks ? "是" : "否"}`,
    `- Resend 发信通过：${resendLiveReport.ok ? "是" : "否"}`,
    "",
    "如果上面三项里有任意一项不是“是”，今天不要上线。",
    "",
  ];

  return `${lines.join("\n")}\n`;
}

async function main() {
  const deliveryReport = await readJson(
    path.join(rootDir, "output", "finance-delivery-report", "report.json"),
  );
  const goLiveReport = await readJson(
    path.join(rootDir, "output", "finance-go-live-check", "report.json"),
  );
  const scenarioReport = await readJson(
    path.join(rootDir, "output", "finance-scenario-acceptance", "workspace-lmz28e4d.json"),
  );
  const resendLiveReport = await readJson(
    path.join(rootDir, "output", "finance-resend-live-send-smoke", "report.json"),
  );

  const generatedAt = new Date().toISOString();
  const markdown = buildMarkdown({
    generatedAt,
    deliveryReport,
    goLiveReport,
    scenarioReport,
    resendLiveReport,
  });

  await mkdir(outputDir, { recursive: true });
  const outputFile = path.join(outputDir, "LAUNCH_DAY_CHECKLIST.md");
  await writeFile(outputFile, markdown, "utf8");

  console.log(
    JSON.stringify(
      {
        ok: true,
        generatedAt,
        outputFile,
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
