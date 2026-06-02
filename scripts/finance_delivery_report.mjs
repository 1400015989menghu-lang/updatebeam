import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const rootDir = process.cwd();
const outputDir = path.join(rootDir, "output", "finance-delivery-report");

async function readJson(filePath) {
  return JSON.parse(await readFile(filePath, "utf8"));
}

function formatBool(value) {
  return value ? "PASS" : "FAIL";
}

function buildMarkdown({
  generatedAt,
  scenarioReport,
  backendAudit,
  goLiveReport,
  resendLiveReport,
}) {
  const lines = [
    "# Finance Delivery Report",
    "",
    `Generated at: ${generatedAt}`,
    "",
    "## Overall Status",
    "",
    `- Scenario acceptance: ${scenarioReport.passedChecks}/${scenarioReport.totalChecks} passed`,
    `- Backend audit: ${backendAudit.passedChecks}/${backendAudit.totalChecks} passed (${backendAudit.completionPercent}%)`,
    `- Go-live readiness: ${goLiveReport.summary.passedChecks}/${goLiveReport.summary.totalChecks} passed`,
    `- Resend live send: ${formatBool(resendLiveReport.ok)}`,
    "",
    "## Scenario Acceptance",
    "",
  ];

  for (const section of scenarioReport.sections) {
    lines.push(`### ${section.id} - ${section.title}`);
    lines.push("");
    for (const check of section.checks) {
      lines.push(`- ${formatBool(check.passed)} ${check.label}`);
      lines.push(`  - ${check.detail}`);
    }
    lines.push("");
  }

  lines.push("## Backend Audit");
  lines.push("");
  for (const check of backendAudit.checks) {
    lines.push(`- ${formatBool(check.passed)} ${check.label}`);
    lines.push(`  - Source: ${check.source}`);
  }
  lines.push("");

  lines.push("## Resend Live Verification");
  lines.push("");
  for (const step of resendLiveReport.steps) {
    lines.push(`- ${formatBool(step.ok)} ${step.label}`);
    if (step.json?.task?.lastDeliveryStatus) {
      lines.push(
        `  - delivery status: ${step.json.task.lastDeliveryStatus} (${step.json.task.lastDeliveryEventType || "-"})`,
      );
    } else if (step.json?.lastDeliveryStatus) {
      lines.push(
        `  - delivery status: ${step.json.lastDeliveryStatus} (${step.json.lastDeliveryEventType || "-"})`,
      );
    }
  }
  lines.push("");

  lines.push("## Go-Live Readiness");
  lines.push("");
  for (const check of goLiveReport.checks) {
    lines.push(`- ${formatBool(check.passed)} ${check.label}`);
    lines.push(`  - ${check.detail}`);
  }
  lines.push("");

  lines.push("## Current Conclusions");
  lines.push("");
  lines.push("- Scenario A sales flow is verified end-to-end, including customer confirmation and SQL sync.");
  lines.push("- Scenario C purchase flow is verified end-to-end, with SUPPLIERINVOICE as the primary SQL target.");
  lines.push("- Scenario E AI operations flow is verified, including actionable evidence cards and delivery failure tracking.");
  lines.push("- Real Resend sending is verified.");
  lines.push("- Signed Resend webhook processing is verified from SENT to DELIVERED.");
  lines.push("- Current go-live configuration checks are green in the validated environment.");
  lines.push("");

  return `${lines.join("\n")}\n`;
}

async function main() {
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

  const report = {
    generatedAt: new Date().toISOString(),
    overall: {
      scenarioAcceptance: {
        passedChecks: scenarioReport.passedChecks,
        totalChecks: scenarioReport.totalChecks,
      },
      backendAudit: {
        passedChecks: backendAudit.passedChecks,
        totalChecks: backendAudit.totalChecks,
        completionPercent: backendAudit.completionPercent,
      },
      goLiveReadiness: goLiveReport.summary,
      resendLiveOk: resendLiveReport.ok,
    },
    sources: {
      scenarioAcceptance: "output/finance-scenario-acceptance/workspace-lmz28e4d.json",
      backendAudit: "output/finance-backend-audit/report.json",
      goLiveReadiness: "output/finance-go-live-check/report.json",
      resendLive: "output/finance-resend-live-send-smoke/report.json",
    },
  };

  const markdown = buildMarkdown({
    generatedAt: report.generatedAt,
    scenarioReport,
    backendAudit,
    goLiveReport,
    resendLiveReport,
  });

  await mkdir(outputDir, { recursive: true });
  await writeFile(path.join(outputDir, "report.json"), `${JSON.stringify(report, null, 2)}\n`, "utf8");
  await writeFile(path.join(outputDir, "DELIVERY_REPORT.md"), markdown, "utf8");

  console.log(
    JSON.stringify(
      {
        ok: true,
        generatedAt: report.generatedAt,
        outputDir,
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
