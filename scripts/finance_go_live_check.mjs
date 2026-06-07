import "dotenv/config";

import fs from "node:fs/promises";
import path from "node:path";
import { spawnSync } from "node:child_process";

const rootDir = process.cwd();
const outputDir = path.join(rootDir, "output", "finance-go-live-check");
const reportPath = path.join(outputDir, "report.json");

const publicMailboxDomains = new Set([
  "gmail.com",
  "googlemail.com",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "yahoo.com",
  "icloud.com",
  "qq.com",
  "163.com",
  "126.com",
]);

function mask(value) {
  if (!value) {
    return null;
  }

  if (value.length <= 8) {
    return `${value.slice(0, 2)}***${value.slice(-2)}`;
  }

  return `${value.slice(0, 4)}...${value.slice(-4)}`;
}

function parseEmailDomain(email) {
  if (!email || !email.includes("@")) {
    return null;
  }

  return email.split("@").pop()?.trim().toLowerCase() || null;
}

function pushCheck(report, input) {
  report.checks.push(input);
  if (!input.passed) {
    report.ok = false;
  }
}

async function writeReport(report) {
  await fs.mkdir(outputDir, { recursive: true });
  await fs.writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
}

function safeJsonParse(value) {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

async function main() {
  const report = {
    ok: true,
    checkedAt: new Date().toISOString(),
    appUrl:
      process.env.APP_URL?.trim() || process.env.NEXT_PUBLIC_APP_URL?.trim() || null,
    workspaceSlug: process.env.WORKSPACE_SLUG?.trim() || null,
    mailProvider: (process.env.MAIL_PROVIDER || "").trim() || null,
    mailFrom: process.env.MAIL_FROM?.trim() || null,
    checks: [],
    advisories: [],
  };

  const appUrl = report.appUrl;
  const workspaceSlug = report.workspaceSlug;
  const mailProvider = report.mailProvider;
  const mailFrom = report.mailFrom;
  const mailFromDomain = parseEmailDomain(mailFrom);
  const resendApiKey = process.env.RESEND_API_KEY?.trim() || "";
  const resendWebhookSecret = process.env.RESEND_WEBHOOK_SECRET?.trim() || "";
  const databaseUrl = process.env.DATABASE_URL?.trim() || "";

  pushCheck(report, {
    label: "App URL is configured",
    passed: Boolean(appUrl),
    detail: appUrl || "APP_URL / NEXT_PUBLIC_APP_URL is missing.",
  });

  if (appUrl) {
    try {
      const parsed = new URL(appUrl);
      pushCheck(report, {
        label: "App URL is valid",
        passed: true,
        detail: parsed.toString(),
      });
    } catch {
      pushCheck(report, {
        label: "App URL is valid",
        passed: false,
        detail: appUrl,
      });
    }
  }

  pushCheck(report, {
    label: "Mail provider is Resend",
    passed: mailProvider === "resend",
    detail: mailProvider || "MAIL_PROVIDER is not set.",
  });

  pushCheck(report, {
    label: "RESEND_API_KEY is configured",
    passed: Boolean(resendApiKey),
    detail: mask(resendApiKey) || "RESEND_API_KEY is missing.",
  });

  pushCheck(report, {
    label: "MAIL_FROM is configured",
    passed: Boolean(mailFrom),
    detail: mailFrom || "MAIL_FROM is missing.",
  });

  pushCheck(report, {
    label: "MAIL_FROM_NAME is configured",
    passed: Boolean(process.env.MAIL_FROM_NAME?.trim()),
    detail: process.env.MAIL_FROM_NAME?.trim() || "MAIL_FROM_NAME is missing.",
  });

  pushCheck(report, {
    label: "RESEND_WEBHOOK_SECRET is configured",
    passed: Boolean(resendWebhookSecret),
    detail: mask(resendWebhookSecret) || "RESEND_WEBHOOK_SECRET is missing.",
  });

  if (mailFromDomain) {
    pushCheck(report, {
      label: "MAIL_FROM does not use a public mailbox domain",
      passed: !publicMailboxDomains.has(mailFromDomain),
      detail: mailFrom,
    });
  }

  if (appUrl) {
    try {
      const response = await fetch(
        new URL("/api/public/health", appUrl).toString(),
      );
      const json = await response.json().catch(() => null);
      const checks = json?.checks || {};

      pushCheck(report, {
        label: "Health endpoint is reachable",
        passed: response.ok,
        detail: response.ok
          ? `${response.status} ${response.statusText}`
          : `${response.status} ${response.statusText}`,
      });

      pushCheck(report, {
        label: "Health reports mailProviderConfigured",
        passed: checks.mailProviderConfigured === true,
        detail: JSON.stringify(checks),
      });

      pushCheck(report, {
        label: "Health reports resendWebhookSecretConfigured",
        passed: checks.resendWebhookSecretConfigured === true,
        detail: JSON.stringify(checks),
      });

      pushCheck(report, {
        label: "Health reports appUrlConfigured",
        passed: checks.appUrlConfigured === true,
        detail: JSON.stringify(checks),
      });
    } catch (error) {
      pushCheck(report, {
        label: "Health endpoint is reachable",
        passed: false,
        detail: error instanceof Error ? error.message : String(error),
      });
    }
  }

  if (workspaceSlug && databaseUrl) {
    const preflightReportPath = path.join(
      rootDir,
      "logs",
      "finance_go_live_workspace_preflight.json",
    );
    const result = spawnSync(
      process.execPath,
      [path.join(rootDir, "scripts", "finance_workspace_sql_preflight.mjs")],
      {
        cwd: rootDir,
        env: {
          ...process.env,
          FINANCE_SQL_PREFLIGHT_REPORT: preflightReportPath,
        },
        encoding: "utf8",
      },
    );

    const preflightReport = safeJsonParse(
      await fs.readFile(preflightReportPath, "utf8").catch(() => "null"),
    );

    pushCheck(report, {
      label: "Workspace SQL preflight passes",
      passed: result.status === 0 && preflightReport?.ok === true,
      detail:
        preflightReport?.error ||
        preflightReport?.remotePreflight?.reason ||
        JSON.stringify({
          sqlMode: preflightReport?.sqlMode ?? null,
          accessKeyPreview: preflightReport?.accessKeyPreview ?? null,
        }),
    });
  } else {
    report.advisories.push(
      "Skipping workspace SQL preflight because WORKSPACE_SLUG or DATABASE_URL is not configured in this shell.",
    );
  }

  report.summary = {
    passedChecks: report.checks.filter((item) => item.passed).length,
    totalChecks: report.checks.length,
  };

  await writeReport(report);
  console.log(JSON.stringify(report, null, 2));

  if (!report.ok) {
    process.exitCode = 1;
  }
}

main().catch(async (error) => {
  const report = {
    ok: false,
    checkedAt: new Date().toISOString(),
    error: error instanceof Error ? error.message : String(error),
    checks: [],
  };
  await writeReport(report);
  console.error(JSON.stringify(report, null, 2));
  process.exitCode = 1;
});
