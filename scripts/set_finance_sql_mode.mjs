import { createCipheriv, createHash, randomBytes } from "node:crypto";

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const DEMO_SQL_ACCESS_KEY_PREFIX = "demo-access-key";

const workspaceSlug = process.env.WORKSPACE_SLUG || "";
const requestedMode = process.env.FINANCE_SQL_MODE || "demo";
const demoAccessKey =
  process.env.FINANCE_DEMO_SQL_ACCESS_KEY || "demo-access-key.sql.my/APIUSER";
const demoSecretKey =
  process.env.FINANCE_DEMO_SQL_SECRET_KEY || "demo-secret-key";
const realAccessKey = process.env.SQL_API_ACCESS_KEY || "";
const realSecretKey = process.env.SQL_API_SECRET_KEY || "";

function getEncryptionSecret() {
  const raw =
    process.env.FINANCE_SQL_CREDENTIALS_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    process.env.AUTH_SECRET ||
    "dev-only-local-sql-credential-secret";

  return createHash("sha256").update(raw).digest();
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

function financeSqlModeLabel(mode) {
  switch (mode) {
    case "demo":
      return "Demo SQL mode";
    case "real":
      return "Real SQL mode";
    default:
      return "SQL not configured";
  }
}

function encryptSecret(value) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getEncryptionSecret(), iv);
  const ciphertext = Buffer.concat([
    cipher.update(value, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return `${iv.toString("base64")}:${authTag.toString("base64")}:${ciphertext.toString("base64")}`;
}

function resolveCredentials(mode) {
  if (mode === "demo") {
    return {
      accessKey: demoAccessKey,
      secretKey: demoSecretKey,
    };
  }

  if (!realAccessKey || !realSecretKey) {
    throw new Error(
      "Real SQL mode requires SQL_API_ACCESS_KEY and SQL_API_SECRET_KEY.",
    );
  }

  return {
    accessKey: realAccessKey,
    secretKey: realSecretKey,
  };
}

async function main() {
  if (!workspaceSlug) {
    throw new Error("WORKSPACE_SLUG is required.");
  }

  if (!["demo", "real"].includes(requestedMode)) {
    throw new Error("FINANCE_SQL_MODE must be either 'demo' or 'real'.");
  }

  const workspace = await prisma.workspace.findUnique({
    where: { slug: workspaceSlug },
    select: {
      id: true,
      slug: true,
      financeSqlConnection: {
        select: {
          syncEnabled: true,
          syncIntervalMinutes: true,
        },
      },
    },
  });

  if (!workspace) {
    throw new Error(`Workspace not found: ${workspaceSlug}`);
  }

  const credentials = resolveCredentials(requestedMode);
  const sqlMode = detectFinanceSqlModeFromAccessKey(credentials.accessKey);

  await prisma.financeSqlConnection.upsert({
    where: { workspaceId: workspace.id },
    update: {
      accessKeyCiphertext: encryptSecret(credentials.accessKey),
      secretKeyCiphertext: encryptSecret(credentials.secretKey),
      syncEnabled: workspace.financeSqlConnection?.syncEnabled ?? true,
      syncIntervalMinutes:
        workspace.financeSqlConnection?.syncIntervalMinutes ?? 60,
      lastVerifiedAt: null,
      lastVerifiedStatus: null,
      lastVerificationError: null,
      lastSyncStartedAt: null,
      lastSyncFinishedAt: null,
      lastSyncStatus: null,
      lastSyncError: null,
    },
    create: {
      workspaceId: workspace.id,
      accessKeyCiphertext: encryptSecret(credentials.accessKey),
      secretKeyCiphertext: encryptSecret(credentials.secretKey),
      syncEnabled: true,
      syncIntervalMinutes: 60,
    },
  });

  console.log(
    JSON.stringify(
      {
        ok: true,
        workspaceSlug: workspace.slug,
        sqlMode,
        sqlModeLabel: financeSqlModeLabel(sqlMode),
        accessKeyPreview: maskCredential(credentials.accessKey),
      },
      null,
      2,
    ),
  );
}

main()
  .catch((error) => {
    console.error(
      JSON.stringify(
        {
          ok: false,
          workspaceSlug,
          requestedMode,
          error: error instanceof Error ? error.message : String(error),
        },
        null,
        2,
      ),
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
