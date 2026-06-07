import { getWorkspaceAutomationPolicy } from "@/lib/finance/automation-policy";
import {
  classifyCustomerDeliveryError,
  classifyFinanceError,
} from "@/lib/finance/error-categorization";
import {
  DOCUMENT_SYNC_SQL_ENTITY_TYPES,
  LEGACY_COMPAT_PURCHASE_SIDE_SQL_ENTITY_TYPES,
} from "@/lib/finance/sql-object";
import { prisma } from "@/lib/prisma";

type Citation = {
  label: string;
  href: string;
  summary: string;
  meta?: {
    kind?: "document" | "review" | "contacts" | "settings";
    status?: string | null;
    counterparty?: string | null;
    amount?: string | null;
    riskLevel?: string | null;
    updatedAt?: string | null;
    deliveryStatus?: string | null;
    sentCount?: number | null;
    error?: string | null;
    targetSqlObject?: string | null;
    documentType?: string | null;
    partyContactId?: string | null;
    syncDecision?: string | null;
    sqlDocNo?: string | null;
    syncJobStatus?: string | null;
    httpStatus?: number | null;
    errorLabel?: string | null;
  };
};

type QueryAnswer = {
  title: string;
  answer: string;
  citations: Citation[];
};

function startOfWeek() {
  const now = new Date();
  const day = now.getDay();
  const diff = (day === 0 ? -6 : 1) - day;
  const monday = new Date(now);
  monday.setDate(now.getDate() + diff);
  monday.setHours(0, 0, 0, 0);
  return monday;
}

function normalize(value: string) {
  return value.trim().toLowerCase();
}

function documentHref(workspaceSlug: string, documentId: string) {
  return `/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance/documents/${encodeURIComponent(documentId)}`;
}

function masterDataHref(workspaceSlug: string, source = "customer") {
  return `/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance/contacts?source=${encodeURIComponent(source)}`;
}

function reviewQueueHref(
  workspaceSlug: string,
  tab: string,
  filters?: {
    risk?: "high";
    amount?: "high";
    delivery?: "failed" | "not_sent";
  },
) {
  const params = new URLSearchParams();
  params.set("tab", tab);

  if (filters?.risk) {
    params.set("risk", filters.risk);
  }

  if (filters?.amount) {
    params.set("amount", filters.amount);
  }

  if (filters?.delivery) {
    params.set("delivery", filters.delivery);
  }

  return `/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance/reviews?${params.toString()}`;
}

function settingsHref(workspaceSlug: string, anchor?: string) {
  const base = `/app/workspaces/${encodeURIComponent(workspaceSlug)}/settings`;
  return anchor ? `${base}#${anchor}` : base;
}

function formatDateTime(value: Date | null | undefined) {
  return value ? value.toISOString().slice(0, 16).replace("T", " ") : "未发送";
}

function formatAmount(value: unknown) {
  if (value === null || value === undefined) {
    return null;
  }

  return String(value);
}

function parseJsonPayload(value: string | null | undefined) {
  if (!value) {
    return null;
  }

  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}

function extractSqlDocNo(payload: unknown) {
  if (!payload || typeof payload !== "object") {
    return null;
  }

  const record = payload as Record<string, unknown>;

  if (typeof record.docno === "string" && record.docno.trim()) {
    return record.docno;
  }

  for (const key of ["post", "verify"]) {
    const nested = record[key];
    if (!nested || typeof nested !== "object") {
      continue;
    }

    const nestedRecord = nested as Record<string, unknown>;
    if (typeof nestedRecord.docno === "string" && nestedRecord.docno.trim()) {
      return nestedRecord.docno;
    }

    for (const arrayKey of ["data", "items", "results", "value"]) {
      const items = nestedRecord[arrayKey];
      if (!Array.isArray(items)) {
        continue;
      }

      for (const item of items) {
        if (
          item &&
          typeof item === "object" &&
          typeof (item as Record<string, unknown>).docno === "string" &&
          (item as Record<string, unknown>).docno
        ) {
          return String((item as Record<string, unknown>).docno);
        }
      }
    }
  }

  return null;
}

async function loadLatestSyncSummaryMap(input: {
  workspaceId: string;
  documentIds: string[];
}) {
  if (!input.documentIds.length) {
    return new Map<
      string,
      {
        sqlDocNo: string | null;
        syncJobStatus: string | null;
        httpStatus: number | null;
        error: string | null;
        errorLabel: string | null;
      }
    >();
  }

  const jobs = await prisma.financeSqlSyncJob.findMany({
    where: {
      workspaceId: input.workspaceId,
      entityId: {
        in: input.documentIds,
      },
      entityType: {
        in: [...DOCUMENT_SYNC_SQL_ENTITY_TYPES],
      },
    },
    orderBy: { createdAt: "desc" },
    include: {
      logs: {
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
  });

  const summaryMap = new Map<
    string,
    {
      sqlDocNo: string | null;
      syncJobStatus: string | null;
        httpStatus: number | null;
        error: string | null;
        errorLabel: string | null;
      }
  >();

  for (const job of jobs) {
    if (summaryMap.has(job.entityId)) {
      continue;
    }

    const latestLog = job.logs[0] || null;
    const parsedRequest = parseJsonPayload(latestLog?.requestPayload);
    const parsedResponse = parseJsonPayload(latestLog?.responsePayload);

    const errorMessage = job.lastErrorMessage || latestLog?.errorCategory || null;
    const classifiedError = errorMessage
      ? classifyFinanceError({
          category: latestLog?.errorCategory || null,
          message: errorMessage,
        })
      : null;

    summaryMap.set(job.entityId, {
      sqlDocNo: extractSqlDocNo(parsedResponse) || extractSqlDocNo(parsedRequest),
      syncJobStatus: job.status || null,
      httpStatus: latestLog?.httpStatus || null,
      error: errorMessage,
      errorLabel: classifiedError?.label || null,
    });
  }

  return summaryMap;
}

function buildDocumentCitation(input: {
  workspaceSlug: string;
  documentId: string;
  label: string;
  summary: string;
  status?: string | null;
  counterparty?: string | null;
  amount?: unknown;
  riskLevel?: string | null;
  updatedAt?: Date | null;
  deliveryStatus?: string | null;
  sentCount?: number | null;
  error?: string | null;
  targetSqlObject?: string | null;
  documentType?: string | null;
  partyContactId?: string | null;
  syncDecision?: string | null;
  sqlDocNo?: string | null;
  syncJobStatus?: string | null;
  httpStatus?: number | null;
  errorLabel?: string | null;
}): Citation {
  return {
    label: input.label,
    href: documentHref(input.workspaceSlug, input.documentId),
    summary: input.summary,
    meta: {
      kind: "document",
      status: input.status || null,
      counterparty: input.counterparty || null,
      amount: formatAmount(input.amount),
      riskLevel: input.riskLevel || null,
      updatedAt: input.updatedAt ? formatDateTime(input.updatedAt) : null,
      deliveryStatus: input.deliveryStatus || null,
      sentCount: input.sentCount ?? null,
      error: input.error || null,
      targetSqlObject: input.targetSqlObject || null,
      documentType: input.documentType || null,
      partyContactId: input.partyContactId || null,
      syncDecision: input.syncDecision || null,
      sqlDocNo: input.sqlDocNo || null,
      syncJobStatus: input.syncJobStatus || null,
      httpStatus: input.httpStatus ?? null,
      errorLabel: input.errorLabel || null,
    },
  };
}

function buildReviewCitation(input: {
  workspaceSlug: string;
  tab: string;
  summary: string;
  risk?: "high";
  amount?: "high";
  delivery?: "failed" | "not_sent";
}): Citation {
  return {
    label: "Review queue",
    href: reviewQueueHref(input.workspaceSlug, input.tab, {
      risk: input.risk,
      amount: input.amount,
      delivery: input.delivery,
    }),
    summary: input.summary,
    meta: {
      kind: "review",
    },
  };
}

const pendingConfirmationStatuses = [
  "REQUIRES_BUSINESS_CONFIRMATION",
  "PENDING_INTERNAL_REVIEW",
  "PENDING_CUSTOMER_CONFIRMATION",
  "APPROVED",
] as const;

export async function answerFinanceQuery(input: {
  workspaceId: string;
  workspaceSlug: string;
  query: string;
}) {
  const query = normalize(input.query);
  const codeMatch = input.query.match(/[A-Z]{1,4}-[A-Z0-9]{2,}/i);
  const docNoMatch = input.query.match(/[A-Z]{1,4}-[0-9A-Z-]{2,}/i);
  const policy = await getWorkspaceAutomationPolicy(input.workspaceId);

  if (
    query.includes("策略") ||
    query.includes("policy") ||
    query.includes("阈值") ||
    query.includes("threshold") ||
    (query.includes("auto") && query.includes("sync"))
  ) {
    const normalSummary = policy.normalRequiresAccountantConfirmation
      ? "普通票据需要内部会计确认后才能同步。"
      : "普通票据会直接自动同步。";
    const highRiskSummary = !policy.highRiskRequiresConfirmation
      ? "高风险票据也会直接自动同步。"
      : policy.highRiskConfirmationMode === "ACCOUNTANT_ONLY"
        ? "高风险票据必须由会计确认后才能同步。"
        : "高风险票据必须由会计或客户确认后才能同步。";

    return {
      title: "Current automation policy",
      answer: `${normalSummary}${highRiskSummary} 当前高金额阈值为 ${policy.highAmountThreshold.toFixed(2)}，低置信度阈值为 ${policy.lowConfidenceThreshold.toFixed(2)}。`,
      citations: [
        {
          label: "Automation policy settings",
          href: settingsHref(input.workspaceSlug, "finance-policy-settings"),
          summary: "查看或调整普通票据自动同步、高风险确认方式、金额阈值和低置信度阈值。",
        },
      ],
    } satisfies QueryAnswer;
  }

  if (
    ((query.includes("高风险") || query.includes("high risk")) &&
      (query.includes("待确认") ||
        query.includes("未确认") ||
        query.includes("pending") ||
        query.includes("confirm"))) ||
    ((query.includes("高金额") || query.includes("high amount")) &&
      (query.includes("待确认") ||
        query.includes("未确认") ||
        query.includes("pending") ||
        query.includes("confirm")))
  ) {
    const onlyHighAmount =
      (query.includes("高金额") || query.includes("high amount")) &&
      !query.includes("高风险") &&
      !query.includes("high risk");
    const rows = await prisma.financeDocument.findMany({
      where: {
        workspaceId: input.workspaceId,
        status: {
          in: [...pendingConfirmationStatuses],
        },
        header: onlyHighAmount
          ? {
              totalAmount: {
                gte: policy.highAmountThreshold,
              },
            }
          : {
              riskLevel: "HIGH_RISK",
            },
      },
      orderBy: { updatedAt: "desc" },
      take: 10,
      include: {
        header: {
          include: {
            partyContact: true,
          },
        },
      },
    });

    if (!rows.length) {
      return {
        title: onlyHighAmount
          ? "No high-amount documents waiting for confirmation"
          : "No high-risk documents waiting for confirmation",
        answer: onlyHighAmount
          ? `当前没有金额大于等于 ${policy.highAmountThreshold.toFixed(2)} 且仍待确认的票据。`
          : "当前没有高风险且仍待确认的票据。",
        citations: [
          buildReviewCitation({
            workspaceSlug: input.workspaceSlug,
            tab: "open",
            amount: onlyHighAmount ? "high" : undefined,
            risk: onlyHighAmount ? undefined : "high",
            summary: "查看待会计确认队列和其他待处理票据。",
          }),
        ],
      } satisfies QueryAnswer;
    }

    return {
      title: onlyHighAmount
        ? "High-amount documents waiting for confirmation"
        : "High-risk documents waiting for confirmation",
      answer: onlyHighAmount
        ? `当前有 ${rows.length} 张金额大于等于 ${policy.highAmountThreshold.toFixed(2)} 的票据仍待确认，最新的是 ${rows
            .slice(0, 3)
            .map((row) => row.header?.docNo || row.sourceFileName)
            .join("、")}。`
        : `当前有 ${rows.length} 张高风险票据仍待确认，最新的是 ${rows
            .slice(0, 3)
            .map((row) => row.header?.docNo || row.sourceFileName)
            .join("、")}。`,
      citations: [
        {
          label: "Automation policy settings",
          href: settingsHref(input.workspaceSlug, "finance-policy-settings"),
          summary: `当前高金额阈值 ${policy.highAmountThreshold.toFixed(2)}，低置信度阈值 ${policy.lowConfidenceThreshold.toFixed(2)}。`,
        },
        ...rows.map((row) =>
          buildDocumentCitation({
            workspaceSlug: input.workspaceSlug,
            documentId: row.id,
            label: row.header?.docNo || row.sourceFileName,
            summary: `状态：${row.status.toLowerCase()}，客商：${row.header?.partyContact?.name || "待匹配"}，金额：${row.header?.totalAmount ? String(row.header.totalAmount) : "-"}`,
            status: row.status,
            counterparty: row.header?.partyContact?.name || null,
            amount: row.header?.totalAmount,
            riskLevel: row.header?.riskLevel || null,
            updatedAt: row.updatedAt,
            targetSqlObject: row.header?.resolvedSqlObjectType || null,
            documentType: row.documentType,
            partyContactId: row.header?.partyContactId || null,
            syncDecision: row.header?.syncDecision || null,
          }),
        ),
      ],
    } satisfies QueryAnswer;
  }

  if (
    ((query.includes("customer") || query.includes("客户")) &&
      (query.includes("confirmation") || query.includes("confirm") || query.includes("确认")) &&
      (query.includes("not sent") ||
        query.includes("unsent") ||
        query.includes("未发送") ||
        query.includes("没发"))) ||
    (query.includes("待客户确认") &&
      (query.includes("未发送") || query.includes("没发")))
  ) {
    const rows = await prisma.financeApprovalTask.findMany({
      where: {
        approvalType: "CUSTOMER",
        status: "PENDING",
        sentCount: 0,
        document: {
          workspaceId: input.workspaceId,
          status: "PENDING_CUSTOMER_CONFIRMATION",
        },
      },
      orderBy: { updatedAt: "desc" },
      take: 10,
      include: {
        document: {
          include: {
            header: {
              include: {
                partyContact: true,
              },
            },
          },
        },
      },
    });

    if (!rows.length) {
      return {
        title: "No customer confirmations waiting to be sent",
        answer: "当前没有待客户确认但尚未发送邮件的票据。",
        citations: [
          buildReviewCitation({
            workspaceSlug: input.workspaceSlug,
            tab: "customer",
            delivery: "not_sent",
            summary: "查看待客户确认队列。",
          }),
        ],
      } satisfies QueryAnswer;
    }

    return {
      title: "Customer confirmations not sent yet",
      answer: `当前有 ${rows.length} 张票据已进入待客户确认，但确认邮件还没发送。最新的是 ${rows
        .slice(0, 3)
        .map((row) => row.document.header?.docNo || row.document.sourceFileName)
        .join("、")}。`,
      citations: [
        buildReviewCitation({
          workspaceSlug: input.workspaceSlug,
          tab: "customer",
          delivery: "not_sent",
          summary: "打开待客户确认队列，优先发送确认邮件。",
        }),
        ...rows.map((row) =>
          buildDocumentCitation({
            workspaceSlug: input.workspaceSlug,
            documentId: row.documentId,
            label: row.document.header?.docNo || row.document.sourceFileName,
            summary: `客商：${row.document.header?.partyContact?.name || "待匹配"}，状态：${row.document.status.toLowerCase()}，发送次数：${row.sentCount}`,
            status: row.document.status,
            counterparty: row.document.header?.partyContact?.name || null,
            amount: row.document.header?.totalAmount,
            riskLevel: row.document.header?.riskLevel || null,
            updatedAt: row.updatedAt,
            deliveryStatus: "NOT_SENT",
            sentCount: row.sentCount,
            targetSqlObject: row.document.header?.resolvedSqlObjectType || null,
            documentType: row.document.documentType,
            partyContactId: row.document.header?.partyContactId || null,
            syncDecision: row.document.header?.syncDecision || null,
          }),
        ),
      ],
    } satisfies QueryAnswer;
  }

  if (
    ((query.includes("customer") || query.includes("客户")) &&
      (query.includes("email") ||
        query.includes("mail") ||
        query.includes("邮件")) &&
      (query.includes("failed") ||
        query.includes("error") ||
        query.includes("失败"))) ||
    (query.includes("客户确认") &&
      query.includes("邮件") &&
      query.includes("失败"))
  ) {
    const rows = await prisma.financeApprovalTask.findMany({
      where: {
        approvalType: "CUSTOMER",
        lastDeliveryStatus: "FAILED",
        document: {
          workspaceId: input.workspaceId,
        },
      },
      orderBy: { updatedAt: "desc" },
      take: 10,
      include: {
        document: {
          include: {
            header: {
              include: {
                partyContact: true,
              },
            },
          },
        },
      },
    });

    if (!rows.length) {
      return {
        title: "No failed customer confirmation emails",
        answer: "当前没有客户确认邮件投递失败的票据。",
        citations: [
          buildReviewCitation({
            workspaceSlug: input.workspaceSlug,
            tab: "customer",
            delivery: "failed",
            summary: "查看待客户确认队列。",
          }),
        ],
      } satisfies QueryAnswer;
    }

    return {
      title: "Failed customer confirmation emails",
      answer: `当前有 ${rows.length} 张票据的客户确认邮件投递失败，最新的是 ${rows
        .slice(0, 3)
        .map((row) => row.document.header?.docNo || row.document.sourceFileName)
        .join("、")}。`,
      citations: [
        buildReviewCitation({
          workspaceSlug: input.workspaceSlug,
          tab: "customer",
          delivery: "failed",
          summary: "打开待客户确认队列，优先处理邮件投递失败的票据。",
        }),
        ...rows.map((row) => {
          const deliveryError = classifyCustomerDeliveryError({
            message: row.lastDeliveryError || null,
          });

          return buildDocumentCitation({
            workspaceSlug: input.workspaceSlug,
            documentId: row.documentId,
            label: row.document.header?.docNo || row.document.sourceFileName,
            summary: `客商：${row.document.header?.partyContact?.name || "待匹配"}，异常：${deliveryError.label}，最近错误：${row.lastDeliveryError || "未知"}，最近尝试：${formatDateTime(row.lastSentAt)}`,
            status: row.document.status,
            counterparty: row.document.header?.partyContact?.name || null,
            amount: row.document.header?.totalAmount,
            riskLevel: row.document.header?.riskLevel || null,
            updatedAt: row.updatedAt,
            deliveryStatus: row.lastDeliveryStatus || null,
            sentCount: row.sentCount,
            error: row.lastDeliveryError || null,
            targetSqlObject: row.document.header?.resolvedSqlObjectType || null,
            documentType: row.document.documentType,
            partyContactId: row.document.header?.partyContactId || null,
            syncDecision: row.document.header?.syncDecision || null,
            errorLabel: deliveryError.label,
          });
        }),
      ],
    } satisfies QueryAnswer;
  }

  if (
    (query.includes("customer") || query.includes("客户")) &&
    (query.includes("confirmation") || query.includes("confirm") || query.includes("确认")) &&
    (query.includes("sent") || query.includes("send") || query.includes("发送"))
  ) {
    const docNo = docNoMatch?.[0] || "";
    const row = docNo
      ? await prisma.financeDocument.findFirst({
          where: {
            workspaceId: input.workspaceId,
            header: {
              docNo,
            },
          },
          orderBy: { updatedAt: "desc" },
          include: {
            header: true,
            approvals: {
              where: {
                approvalType: "CUSTOMER",
              },
              orderBy: { createdAt: "desc" },
              take: 1,
            },
          },
        })
      : null;

    if (!row) {
      return {
        title: "Document not found for customer confirmation send status",
        answer: docNo
          ? `没有在当前工作区里找到单号为 ${docNo} 的票据。`
          : "请在问题里带上单号，例如 IV-001。",
        citations: [],
      } satisfies QueryAnswer;
    }

    const task = row.approvals[0] || null;

    if (!task) {
      return {
        title: "No customer confirmation task",
        answer: `票据 ${row.header?.docNo || row.sourceFileName} 还没有生成客户确认任务。`,
        citations: [
          buildDocumentCitation({
            workspaceSlug: input.workspaceSlug,
            documentId: row.id,
            label: row.header?.docNo || row.sourceFileName,
            summary: `当前状态：${row.status.toLowerCase()}，目标对象：${(row.header?.resolvedSqlObjectType || "unknown").toLowerCase()}`,
            status: row.status,
            amount: row.header?.totalAmount,
            riskLevel: row.header?.riskLevel || null,
            updatedAt: row.updatedAt,
            targetSqlObject: row.header?.resolvedSqlObjectType || null,
            documentType: row.documentType,
            partyContactId: row.header?.partyContactId || null,
            syncDecision: row.header?.syncDecision || null,
          }),
        ],
      } satisfies QueryAnswer;
    }

    return {
      title: "Customer confirmation send status",
      answer: `票据 ${row.header?.docNo || row.sourceFileName} 的客户确认邮件${task.sentCount ? `最近一次发送时间是 ${formatDateTime(task.lastSentAt)}` : "尚未发送"}，当前投递状态为 ${(task.lastDeliveryStatus || "NOT_SENT").toLowerCase()}。`,
      citations: [
        buildDocumentCitation({
          workspaceSlug: input.workspaceSlug,
          documentId: row.id,
          label: row.header?.docNo || row.sourceFileName,
          summary: `发送次数：${task.sentCount}，最近发送：${formatDateTime(task.lastSentAt)}，投递状态：${task.lastDeliveryStatus || "NOT_SENT"}`,
          status: row.status,
          amount: row.header?.totalAmount,
          riskLevel: row.header?.riskLevel || null,
          updatedAt: row.updatedAt,
          deliveryStatus: task.lastDeliveryStatus || "NOT_SENT",
          sentCount: task.sentCount,
          error: task.lastDeliveryError || null,
          targetSqlObject: row.header?.resolvedSqlObjectType || null,
          documentType: row.documentType,
          partyContactId: row.header?.partyContactId || null,
          syncDecision: row.header?.syncDecision || null,
          errorLabel:
            task.lastDeliveryStatus === "FAILED"
              ? classifyCustomerDeliveryError({
                  message: task.lastDeliveryError || null,
                }).label
              : null,
        }),
      ],
    } satisfies QueryAnswer;
  }

  if (
    query.includes("failed") &&
    query.includes("purchase") &&
    query.includes("sync")
  ) {
    const rows = await prisma.financeDocument.findMany({
      where: {
        workspaceId: input.workspaceId,
        status: "SYNC_FAILED",
        header: {
          resolvedSqlObjectType: {
            in: [...LEGACY_COMPAT_PURCHASE_SIDE_SQL_ENTITY_TYPES],
          },
        },
        updatedAt: {
          gte: startOfWeek(),
        },
      },
      orderBy: { updatedAt: "desc" },
      take: 10,
      include: {
        header: true,
      },
    });
    const syncSummaryMap = await loadLatestSyncSummaryMap({
      workspaceId: input.workspaceId,
      documentIds: rows.map((row) => row.id),
    });

    if (!rows.length) {
      return {
        title: "No failed purchase syncs this week",
        answer: "本周没有查到同步失败的采购发票。",
        citations: [],
      } satisfies QueryAnswer;
    }

    return {
      title: "Purchase sync failures this week",
      answer: `本周共有 ${rows.length} 张采购发票同步失败。最新的是 ${rows
        .slice(0, 3)
        .map((row) => row.header?.docNo || row.sourceFileName)
        .join("、")}。`,
      citations: rows.map((row) => {
        const syncSummary = syncSummaryMap.get(row.id);

        return buildDocumentCitation({
          workspaceSlug: input.workspaceSlug,
          documentId: row.id,
          label: row.header?.docNo || row.sourceFileName,
          summary: `状态：${row.status.toLowerCase()}，更新时间：${row.updatedAt.toISOString().slice(0, 16).replace("T", " ")}`,
          status: row.status,
          amount: row.header?.totalAmount,
          riskLevel: row.header?.riskLevel || null,
          updatedAt: row.updatedAt,
          targetSqlObject: row.header?.resolvedSqlObjectType || null,
          documentType: row.documentType,
          partyContactId: row.header?.partyContactId || null,
          syncDecision: row.header?.syncDecision || null,
          sqlDocNo: syncSummary?.sqlDocNo || null,
          syncJobStatus: syncSummary?.syncJobStatus || null,
          httpStatus: syncSummary?.httpStatus ?? null,
          error: syncSummary?.error || null,
          errorLabel: syncSummary?.errorLabel || null,
        });
      }),
    } satisfies QueryAnswer;
  }

  if (
    (query.includes("customer") || query.includes("客户")) &&
    (query.includes("pulled from sql") ||
      query.includes("synced from sql") ||
      query.includes("拉取") ||
      query.includes("同步"))
  ) {
    const code = codeMatch?.[0] || "";
    const row = code
      ? await prisma.financeContact.findFirst({
          where: {
            workspaceId: input.workspaceId,
            code,
            contactType: "CUSTOMER",
            active: true,
          },
        })
      : null;

    if (!row) {
      return {
        title: "Customer not found in SQL cache",
        answer: code
          ? `没有在当前工作区的 SQL 主数据缓存中找到 customer ${code}。`
          : "请在问题里带上 customer 编码，例如 C-001。",
        citations: [
          {
            label: "SQL master data directory",
            href: masterDataHref(input.workspaceSlug, "customer"),
            summary: "查看当前工作区已同步的 customer 缓存。",
          },
        ],
      } satisfies QueryAnswer;
    }

    return {
      title: "Customer exists in SQL cache",
      answer: `customer ${row.code} 已经从 SQL 拉取到当前工作区，名称为 ${row.name}。`,
      citations: [
        {
          label: row.code,
          href: `/app/workspaces/${encodeURIComponent(input.workspaceSlug)}/finance/contacts/${encodeURIComponent(row.id)}`,
          summary: `名称：${row.name}，最近同步：${row.lastSyncedAt ? row.lastSyncedAt.toISOString().slice(0, 16).replace("T", " ") : "未知"}`,
        },
      ],
    } satisfies QueryAnswer;
  }

  if (
    (query.includes("supplier") || query.includes("供应商")) &&
    (query.includes("pulled from sql") ||
      query.includes("synced from sql") ||
      query.includes("拉取") ||
      query.includes("同步"))
  ) {
    const code = codeMatch?.[0] || "";
    const row = code
      ? await prisma.financeContact.findFirst({
          where: {
            workspaceId: input.workspaceId,
            code,
            contactType: "SUPPLIER",
            active: true,
          },
        })
      : null;

    if (!row) {
      return {
        title: "Supplier not found in SQL cache",
        answer: code
          ? `没有在当前工作区的 SQL 主数据缓存中找到 supplier ${code}。`
          : "请在问题里带上 supplier 编码，例如 S-001。",
        citations: [
          {
            label: "SQL master data directory",
            href: masterDataHref(input.workspaceSlug, "supplier"),
            summary: "查看当前工作区已同步的 supplier 缓存。",
          },
        ],
      } satisfies QueryAnswer;
    }

    return {
      title: "Supplier exists in SQL cache",
      answer: `supplier ${row.code} 已经从 SQL 拉取到当前工作区，名称为 ${row.name}。`,
      citations: [
        {
          label: row.code,
          href: `/app/workspaces/${encodeURIComponent(input.workspaceSlug)}/finance/contacts/${encodeURIComponent(row.id)}`,
          summary: `名称：${row.name}，最近同步：${row.lastSyncedAt ? row.lastSyncedAt.toISOString().slice(0, 16).replace("T", " ") : "未知"}`,
        },
      ],
    } satisfies QueryAnswer;
  }

  if (
    query.includes("待客户确认") ||
    (query.includes("customer") && query.includes("confirmation")) ||
    (query.includes("customer") && query.includes("confirm")) ||
    (query.includes("客户") && query.includes("确认"))
  ) {
    const rows = await prisma.financeDocument.findMany({
      where: {
        workspaceId: input.workspaceId,
        status: "PENDING_CUSTOMER_CONFIRMATION",
      },
      orderBy: { updatedAt: "desc" },
      take: 10,
      include: {
        header: {
          include: {
            partyContact: true,
          },
        },
      },
    });

    if (!rows.length) {
      return {
        title: "No documents waiting for customer confirmation",
        answer: "当前没有待客户确认的票据。",
        citations: [
          buildReviewCitation({
            workspaceSlug: input.workspaceSlug,
            tab: "customer",
            summary: "查看待客户确认队列。",
          }),
        ],
      } satisfies QueryAnswer;
    }

    return {
      title: "Documents waiting for customer confirmation",
      answer: `当前有 ${rows.length} 张票据待客户确认，最新的是 ${rows
        .slice(0, 3)
        .map((row) => row.header?.docNo || row.sourceFileName)
        .join("、")}。`,
      citations: [
        buildReviewCitation({
          workspaceSlug: input.workspaceSlug,
          tab: "customer",
          summary: "打开待客户确认队列。",
        }),
        ...rows.map((row) =>
          buildDocumentCitation({
            workspaceSlug: input.workspaceSlug,
            documentId: row.id,
            label: row.header?.docNo || row.sourceFileName,
            summary: `状态：${row.status.toLowerCase()}，客商：${row.header?.partyContact?.name || "待匹配"}`,
            status: row.status,
            counterparty: row.header?.partyContact?.name || null,
            amount: row.header?.totalAmount,
            riskLevel: row.header?.riskLevel || null,
            updatedAt: row.updatedAt,
            targetSqlObject: row.header?.resolvedSqlObjectType || null,
            documentType: row.documentType,
            partyContactId: row.header?.partyContactId || null,
            syncDecision: row.header?.syncDecision || null,
          }),
        ),
      ],
    } satisfies QueryAnswer;
  }

  if (
    query.includes("待会计确认") ||
    (query.includes("accountant") && query.includes("confirm")) ||
    (query.includes("会计") && query.includes("确认"))
  ) {
    const rows = await prisma.financeDocument.findMany({
      where: {
        workspaceId: input.workspaceId,
        status: "PENDING_INTERNAL_REVIEW",
      },
      orderBy: { updatedAt: "desc" },
      take: 10,
      include: {
        header: true,
      },
    });

    if (!rows.length) {
      return {
        title: "No documents waiting for accountant confirmation",
        answer: "当前没有待会计确认的票据。",
        citations: [
          buildReviewCitation({
            workspaceSlug: input.workspaceSlug,
            tab: "internal",
            summary: "查看待会计确认队列。",
          }),
        ],
      } satisfies QueryAnswer;
    }

    return {
      title: "Documents waiting for accountant confirmation",
      answer: `当前有 ${rows.length} 张票据待会计确认，最新的是 ${rows
        .slice(0, 3)
        .map((row) => row.header?.docNo || row.sourceFileName)
        .join("、")}。`,
      citations: [
        buildReviewCitation({
          workspaceSlug: input.workspaceSlug,
          tab: "internal",
          summary: "打开待会计确认队列。",
        }),
        ...rows.map((row) =>
          buildDocumentCitation({
            workspaceSlug: input.workspaceSlug,
            documentId: row.id,
            label: row.header?.docNo || row.sourceFileName,
            summary: `状态：${row.status.toLowerCase()}，更新时间：${row.updatedAt.toISOString().slice(0, 16).replace("T", " ")}`,
            status: row.status,
            amount: row.header?.totalAmount,
            riskLevel: row.header?.riskLevel || null,
            updatedAt: row.updatedAt,
            targetSqlObject: row.header?.resolvedSqlObjectType || null,
            documentType: row.documentType,
            partyContactId: row.header?.partyContactId || null,
            syncDecision: row.header?.syncDecision || null,
          }),
        ),
      ],
    } satisfies QueryAnswer;
  }

  if (
    query.includes("待业务确认") ||
    (query.includes("business") && query.includes("confirm")) ||
    (query.includes("业务") && query.includes("确认"))
  ) {
    const rows = await prisma.financeDocument.findMany({
      where: {
        workspaceId: input.workspaceId,
        status: "REQUIRES_BUSINESS_CONFIRMATION",
      },
      orderBy: { updatedAt: "desc" },
      take: 10,
      include: {
        header: true,
      },
    });

    if (!rows.length) {
      return {
        title: "No documents waiting for business confirmation",
        answer: "当前没有待业务归属确认的票据。",
        citations: [
          buildReviewCitation({
            workspaceSlug: input.workspaceSlug,
            tab: "business",
            summary: "查看待业务归属确认队列。",
          }),
        ],
      } satisfies QueryAnswer;
    }

    return {
      title: "Documents waiting for business confirmation",
      answer: `当前有 ${rows.length} 张票据待业务归属确认，最新的是 ${rows
        .slice(0, 3)
        .map((row) => row.header?.docNo || row.sourceFileName)
        .join("、")}。`,
      citations: [
        buildReviewCitation({
          workspaceSlug: input.workspaceSlug,
          tab: "business",
          summary: "打开待业务归属确认队列。",
        }),
        ...rows.map((row) =>
          buildDocumentCitation({
            workspaceSlug: input.workspaceSlug,
            documentId: row.id,
            label: row.header?.docNo || row.sourceFileName,
            summary: `状态：${row.status.toLowerCase()}，更新时间：${row.updatedAt.toISOString().slice(0, 16).replace("T", " ")}`,
            status: row.status,
            amount: row.header?.totalAmount,
            riskLevel: row.header?.riskLevel || null,
            updatedAt: row.updatedAt,
            targetSqlObject: row.header?.resolvedSqlObjectType || null,
            documentType: row.documentType,
            partyContactId: row.header?.partyContactId || null,
            syncDecision: row.header?.syncDecision || null,
          }),
        ),
      ],
    } satisfies QueryAnswer;
  }

  if (
    query.includes("latest status") ||
    query.includes("status") ||
    query.includes("状态")
  ) {
    const docNo = docNoMatch?.[0] || "";
    const row = docNo
      ? await prisma.financeDocument.findFirst({
          where: {
            workspaceId: input.workspaceId,
            header: {
              docNo,
            },
          },
          orderBy: { updatedAt: "desc" },
          include: {
            header: true,
          },
        })
      : null;
    const syncSummaryMap = row
      ? await loadLatestSyncSummaryMap({
          workspaceId: input.workspaceId,
          documentIds: [row.id],
        })
      : null;
    const syncSummary = row ? syncSummaryMap?.get(row.id) || null : null;

    if (!row) {
      return {
        title: "Document not found",
        answer: docNo
          ? `没有在当前工作区里找到单号为 ${docNo} 的票据。`
          : "请在问题里带上单号，例如 IV-001。",
        citations: [],
      } satisfies QueryAnswer;
    }

    return {
      title: "Latest document status",
      answer: `票据 ${row.header?.docNo || row.sourceFileName} 当前状态为 ${row.status.toLowerCase()}。目标 SQL 对象是 ${(row.header?.resolvedSqlObjectType || "unknown").toLowerCase()}。${syncSummary?.sqlDocNo ? ` 最近一次 SQL 单号是 ${syncSummary.sqlDocNo}。` : ""}${syncSummary?.error ? ` 最近同步错误：${syncSummary.error}。` : ""}`,
      citations: [
        buildDocumentCitation({
          workspaceSlug: input.workspaceSlug,
          documentId: row.id,
          label: row.header?.docNo || row.sourceFileName,
          summary: `状态：${row.status.toLowerCase()}，目标对象：${(row.header?.resolvedSqlObjectType || "unknown").toLowerCase()}`,
          status: row.status,
          amount: row.header?.totalAmount,
          riskLevel: row.header?.riskLevel || null,
          updatedAt: row.updatedAt,
          targetSqlObject: row.header?.resolvedSqlObjectType || null,
          documentType: row.documentType,
          partyContactId: row.header?.partyContactId || null,
          syncDecision: row.header?.syncDecision || null,
          sqlDocNo: syncSummary?.sqlDocNo || null,
          syncJobStatus: syncSummary?.syncJobStatus || null,
          httpStatus: syncSummary?.httpStatus ?? null,
          error: syncSummary?.error || null,
          errorLabel: syncSummary?.errorLabel || null,
        }),
      ],
    } satisfies QueryAnswer;
  }

  return {
    title: "Query not recognized",
    answer:
      "当前第一版 AI 查询已支持：采购发票同步失败、customer 或 supplier 是否已从 SQL 拉取、待业务/会计/客户确认队列、客户确认邮件发送失败/发送时间，以及按单号查询票据状态。你可以换一种更具体的问法。",
    citations: [],
  } satisfies QueryAnswer;
}
