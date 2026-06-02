import { createDecipheriv, createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { spawnSync } from "node:child_process";

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const DEMO_SQL_ACCESS_KEY_PREFIX = "demo-access-key";
const DEFAULT_REPORT_PATH = path.join(
  process.cwd(),
  "logs",
  "finance_workspace_sql_preflight_last.json",
);

function getEncryptionSecret() {
  const raw =
    process.env.FINANCE_SQL_CREDENTIALS_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    process.env.AUTH_SECRET ||
    "dev-only-local-sql-credential-secret";

  return createHash("sha256").update(raw).digest();
}

function decryptSecret(payload) {
  const [ivEncoded, authTagEncoded, ciphertextEncoded] = payload.split(":");

  if (!ivEncoded || !authTagEncoded || !ciphertextEncoded) {
    throw new Error("Stored SQL credential is malformed.");
  }

  const decipher = createDecipheriv(
    "aes-256-gcm",
    getEncryptionSecret(),
    Buffer.from(ivEncoded, "base64"),
  );
  decipher.setAuthTag(Buffer.from(authTagEncoded, "base64"));

  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(ciphertextEncoded, "base64")),
    decipher.final(),
  ]);

  return plaintext.toString("utf8");
}

function maskCredential(value) {
  if (!value) {
    return "";
  }

  if (value.length <= 10) {
    return `${value.slice(0, 2)}***${value.slice(-2)}`;
  }

  return `${value.slice(0, 6)}...${value.slice(-4)}`;
}

function detectFinanceSqlModeFromAccessKey(accessKey) {
  if (!accessKey) {
    return "unconfigured";
  }

  return accessKey.startsWith(DEMO_SQL_ACCESS_KEY_PREFIX) ? "demo" : "real";
}

async function writeReport(reportPath, payload) {
  await fs.mkdir(path.dirname(reportPath), { recursive: true });
  await fs.writeFile(reportPath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
}

async function main() {
  const workspaceSlug = process.env.WORKSPACE_SLUG || "";
  const reportPath = process.env.FINANCE_SQL_PREFLIGHT_REPORT || DEFAULT_REPORT_PATH;
  const skipRemote = process.env.FINANCE_SQL_PREFLIGHT_SKIP_REMOTE === "1";

  if (!workspaceSlug) {
    throw new Error("WORKSPACE_SLUG is required.");
  }

  const workspace = await prisma.workspace.findUnique({
    where: { slug: workspaceSlug },
    select: {
      id: true,
      slug: true,
      financeSqlConnection: {
        select: {
          accessKeyCiphertext: true,
          secretKeyCiphertext: true,
          syncEnabled: true,
          syncIntervalMinutes: true,
          lastVerifiedAt: true,
          lastVerifiedStatus: true,
          lastVerificationError: true,
          lastSyncStartedAt: true,
          lastSyncFinishedAt: true,
          lastSyncStatus: true,
          lastSyncError: true,
        },
      },
    },
  });

  if (!workspace) {
    throw new Error(`Workspace not found: ${workspaceSlug}`);
  }

  if (!workspace.financeSqlConnection) {
    const report = {
      ok: false,
      workspaceSlug,
      sqlMode: "unconfigured",
      checkedAt: new Date().toISOString(),
      error: "Finance SQL connection is not configured for this workspace.",
    };
    await writeReport(reportPath, report);
    console.log(JSON.stringify(report, null, 2));
    process.exitCode = 1;
    return;
  }

  const accessKey = decryptSecret(
    workspace.financeSqlConnection.accessKeyCiphertext,
  );
  const secretKey = decryptSecret(
    workspace.financeSqlConnection.secretKeyCiphertext,
  );
  const sqlMode = detectFinanceSqlModeFromAccessKey(accessKey);

  const report = {
    ok: true,
    workspaceSlug,
    checkedAt: new Date().toISOString(),
    sqlMode,
    accessKeyPreview: maskCredential(accessKey),
    connection: {
      syncEnabled: workspace.financeSqlConnection.syncEnabled,
      syncIntervalMinutes: workspace.financeSqlConnection.syncIntervalMinutes,
      lastVerifiedAt: workspace.financeSqlConnection.lastVerifiedAt?.toISOString() ?? null,
      lastVerifiedStatus: workspace.financeSqlConnection.lastVerifiedStatus,
      lastVerificationError: workspace.financeSqlConnection.lastVerificationError,
      lastSyncStartedAt: workspace.financeSqlConnection.lastSyncStartedAt?.toISOString() ?? null,
      lastSyncFinishedAt: workspace.financeSqlConnection.lastSyncFinishedAt?.toISOString() ?? null,
      lastSyncStatus: workspace.financeSqlConnection.lastSyncStatus,
      lastSyncError: workspace.financeSqlConnection.lastSyncError,
    },
    remotePreflight: {
      attempted: false,
      skipped: false,
      reason: null,
      smokeExitCode: null,
      reportPath: null,
      smokeReport: null,
      stdout: null,
      stderr: null,
    },
  };

  if (skipRemote) {
    report.remotePreflight.skipped = true;
    report.remotePreflight.reason = "Skipped by FINANCE_SQL_PREFLIGHT_SKIP_REMOTE=1.";
  } else if (sqlMode !== "real") {
    report.remotePreflight.skipped = true;
    report.remotePreflight.reason =
      "Remote SQL preflight only runs for real SQL mode.";
  } else {
    const smokeReportPath = path.join(
      process.cwd(),
      "logs",
      `finance_workspace_sql_preflight_smoke_${workspaceSlug}.json`,
    );
    const result = spawnSync(
      "python3",
      [
        "scripts/sql_api_finance_smoke.py",
        "--safe-read-only",
        "--report-path",
        smokeReportPath,
      ],
      {
        cwd: process.cwd(),
        env: {
          ...process.env,
          SQL_API_ACCESS_KEY: accessKey,
          SQL_API_SECRET_KEY: secretKey,
        },
        encoding: "utf8",
      },
    );

    report.remotePreflight.attempted = true;
    report.remotePreflight.smokeExitCode = result.status;
    report.remotePreflight.reportPath = smokeReportPath;
    report.remotePreflight.stdout = result.stdout?.trim() || null;
    report.remotePreflight.stderr = result.stderr?.trim() || null;

    try {
      const smokeReport = JSON.parse(
        await fs.readFile(smokeReportPath, "utf8"),
      );
      report.remotePreflight.smokeReport = smokeReport;
      if (result.status !== 0 || smokeReport.exit_code !== 0) {
        report.ok = false;
      }
    } catch (error) {
      report.ok = false;
      report.remotePreflight.reason =
        error instanceof Error
          ? `Failed to parse smoke report: ${error.message}`
          : "Failed to parse smoke report.";
    }
  }

  await writeReport(reportPath, report);
  console.log(JSON.stringify(report, null, 2));
  if (!report.ok) {
    process.exitCode = 1;
  }
}

main()
  .catch(async (error) => {
    const reportPath =
      process.env.FINANCE_SQL_PREFLIGHT_REPORT || DEFAULT_REPORT_PATH;
    const payload = {
      ok: false,
      workspaceSlug: process.env.WORKSPACE_SLUG || "",
      checkedAt: new Date().toISOString(),
      error: error instanceof Error ? error.message : String(error),
    };
    await writeReport(reportPath, payload);
    console.error(JSON.stringify(payload, null, 2));
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
