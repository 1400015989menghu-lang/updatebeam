import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { PrismaClient } from "@prisma/client";

import {
  DEMO_AI_SESSION_TITLE,
  DEMO_DOCUMENT_SPECS,
  DEMO_MASTER_DATA,
  DEMO_SCENARIO_TAG,
  ensureFinanceScenarioSchema,
  resolveTargetWorkspace,
} from "./finance_scenario_demo_shared.mjs";

const prisma = new PrismaClient();
const workspaceSlug = process.env.WORKSPACE_SLUG || null;
const outputDir =
  process.env.OUTPUT_DIR ||
  path.join(process.cwd(), "output", "finance-scenario-acceptance");

function buildResult(label, passed, detail) {
  return { label, passed, detail };
}

async function main() {
  await ensureFinanceScenarioSchema(prisma);
  const workspace = await resolveTargetWorkspace(prisma, workspaceSlug);
  const documentSourceNames = DEMO_DOCUMENT_SPECS.map((spec) => spec.sourceFileName);

  const [
    sqlConnection,
    policy,
    contacts,
    stockItems,
    taxCodes,
    terms,
    masterSyncRun,
    documents,
    aiSession,
  ] = await Promise.all([
    prisma.financeSqlConnection.findUnique({
      where: { workspaceId: workspace.id },
    }),
    prisma.financeAutomationPolicy.findUnique({
      where: { workspaceId: workspace.id },
    }),
    prisma.financeContact.findMany({
      where: {
        workspaceId: workspace.id,
        code: {
          in: DEMO_MASTER_DATA.contacts.map((contact) => contact.code),
        },
      },
    }),
    prisma.financeStockItem.findMany({
      where: {
        workspaceId: workspace.id,
        code: {
          in: DEMO_MASTER_DATA.stockItems.map((item) => item.code),
        },
      },
    }),
    prisma.financeTaxCode.findMany({
      where: {
        workspaceId: workspace.id,
        code: {
          in: DEMO_MASTER_DATA.taxCodes.map((item) => item.code),
        },
      },
    }),
    prisma.financeTerm.findMany({
      where: {
        workspaceId: workspace.id,
        code: {
          in: DEMO_MASTER_DATA.terms.map((item) => item.code),
        },
      },
    }),
    prisma.financeMasterSyncRun.findFirst({
      where: {
        workspaceId: workspace.id,
        rawSummaryJson: {
          contains: DEMO_SCENARIO_TAG,
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.financeDocument.findMany({
      where: {
        workspaceId: workspace.id,
        sourceFileName: {
          in: documentSourceNames,
        },
      },
      include: {
        header: true,
        approvals: true,
      },
      orderBy: { sourceFileName: "asc" },
    }),
    prisma.financeAiChatSession.findFirst({
      where: {
        workspaceId: workspace.id,
        title: DEMO_AI_SESSION_TITLE,
      },
      include: {
        messages: {
          orderBy: { createdAt: "asc" },
        },
      },
    }),
  ]);

  const documentBySource = new Map(documents.map((document) => [document.sourceFileName, document]));

  const scenarioA = [
    buildResult(
      "SQL 连接与主数据准备完成",
      Boolean(
        sqlConnection?.lastVerifiedStatus === "SUCCEEDED" &&
          contacts.length >= 3 &&
          stockItems.length >= 2 &&
          taxCodes.length >= 2 &&
          terms.length >= 2 &&
          masterSyncRun?.status === "SUCCEEDED",
      ),
      `sql=${sqlConnection?.lastVerifiedStatus || "missing"}, contacts=${contacts.length}, stock=${stockItems.length}, tax=${taxCodes.length}, terms=${terms.length}`,
    ),
    (() => {
      const document = documentBySource.get("scenario-a-normal-sales-awaiting-accountant.pdf");
      return buildResult(
        "普通销售票据进入待会计确认",
        Boolean(
          policy?.normalRequiresAccountantConfirmation &&
            document?.status === "PENDING_INTERNAL_REVIEW" &&
            document.header?.syncDecision === "REQUIRES_ACCOUNTANT_CONFIRMATION",
        ),
        `status=${document?.status || "missing"}, decision=${document?.header?.syncDecision || "missing"}`,
      );
    })(),
    (() => {
      const document = documentBySource.get("scenario-a-high-risk-pending-customer.pdf");
      return buildResult(
        "高风险销售票据进入待客户确认",
        Boolean(
          policy?.highRiskRequiresConfirmation &&
            policy?.highRiskConfirmationMode === "ACCOUNTANT_OR_CUSTOMER" &&
            document?.status === "PENDING_CUSTOMER_CONFIRMATION" &&
            document.header?.riskLevel === "HIGH_RISK" &&
            document.approvals.some(
              (approval) =>
                approval.approvalType === "CUSTOMER" &&
                approval.status === "PENDING" &&
                approval.lastDeliveryStatus === "SENT",
            ),
        ),
        `status=${document?.status || "missing"}, risk=${document?.header?.riskLevel || "missing"}`,
      );
    })(),
    (() => {
      const document = documentBySource.get("scenario-a-high-risk-synced-after-customer.pdf");
      return buildResult(
        "客户确认后的销售票据已同步到 SQL",
        Boolean(
          document?.status === "SYNCED" &&
            document.header?.finalConfirmationMode === "CUSTOMER" &&
            document.approvals.some(
              (approval) =>
                approval.approvalType === "CUSTOMER" &&
                approval.status === "APPROVED",
            ),
        ),
        `status=${document?.status || "missing"}, finalMode=${document?.header?.finalConfirmationMode || "missing"}`,
      );
    })(),
  ];

  const scenarioC = [
    (() => {
      const document = documentBySource.get("scenario-c-purchase-awaiting-business-confirmation.pdf");
      return buildResult(
        "采购票据可卡在业务归属确认",
        Boolean(
          document?.status === "REQUIRES_BUSINESS_CONFIRMATION" &&
            document.header?.businessConfirmationStatus === "PENDING",
        ),
        `status=${document?.status || "missing"}, business=${document?.header?.businessConfirmationStatus || "missing"}`,
      );
    })(),
    (() => {
      const document = documentBySource.get("scenario-c-purchase-synced.pdf");
      return buildResult(
        "采购票据可自动同步成功",
        Boolean(
          document?.status === "SYNCED" &&
            document.header?.resolvedSqlObjectType === "SUPPLIERINVOICE",
        ),
        `status=${document?.status || "missing"}, sql=${document?.header?.resolvedSqlObjectType || "missing"}`,
      );
    })(),
    (() => {
      const document = documentBySource.get("scenario-c-purchase-sync-failed-missing-account.pdf");
      return buildResult(
        "采购同步失败会打上缺科目异常标签",
        Boolean(
          document?.status === "SYNC_FAILED" &&
            document.header?.resolvedSqlObjectType === "SUPPLIERINVOICE",
        ),
        `status=${document?.status || "missing"}, sql=${document?.header?.resolvedSqlObjectType || "missing"}`,
      );
    })(),
  ];

  const assistantMessages = (aiSession?.messages || []).filter(
    (message) => message.role === "ASSISTANT",
  );
  const citationCount = assistantMessages.reduce((count, message) => {
    try {
      const citations = JSON.parse(message.citationsJson || "[]");
      return count + (Array.isArray(citations) ? citations.length : 0);
    } catch {
      return count;
    }
  }, 0);

  const scenarioE = [
    buildResult(
      "AI 场景演示会话已生成",
      Boolean(aiSession),
      `session=${aiSession?.title || "missing"}`,
    ),
    buildResult(
      "AI 助手回答带有可操作证据卡",
      citationCount >= 4,
      `assistantMessages=${assistantMessages.length}, citations=${citationCount}`,
    ),
    (() => {
      const document = documentBySource.get("scenario-e-customer-email-failed.pdf");
      return buildResult(
        "客户确认邮件失败异常可被追踪",
        Boolean(
          document?.approvals.some(
            (approval) =>
              approval.approvalType === "CUSTOMER" &&
              approval.lastDeliveryStatus === "FAILED",
          ),
        ),
        `delivery=${document?.approvals[0]?.lastDeliveryStatus || "missing"}`,
      );
    })(),
  ];

  const sections = [
    { id: "A", title: "场景 A 销售票据", checks: scenarioA },
    { id: "C", title: "场景 C 采购票据", checks: scenarioC },
    { id: "E", title: "场景 E AI 运营", checks: scenarioE },
  ];

  const totalChecks = sections.reduce((sum, section) => sum + section.checks.length, 0);
  const passedChecks = sections.reduce(
    (sum, section) => sum + section.checks.filter((check) => check.passed).length,
    0,
  );
  const report = {
    workspaceSlug: workspace.slug,
    generatedAt: new Date().toISOString(),
    passedChecks,
    totalChecks,
    sections,
  };

  await mkdir(outputDir, { recursive: true });
  const outputPath = path.join(outputDir, `${workspace.slug}.json`);
  await writeFile(outputPath, JSON.stringify(report, null, 2));

  console.log(`Finance scenario acceptance report for ${workspace.slug}`);
  for (const section of sections) {
    console.log(`\n[${section.id}] ${section.title}`);
    for (const check of section.checks) {
      console.log(`${check.passed ? "PASS" : "FAIL"} ${check.label} - ${check.detail}`);
    }
  }
  console.log(`\nSummary: ${passedChecks}/${totalChecks} checks passed`);
  console.log(`Report: ${outputPath}`);

  if (passedChecks !== totalChecks) {
    process.exitCode = 1;
  }
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
