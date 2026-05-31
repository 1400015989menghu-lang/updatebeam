export type FinanceErrorCategory =
  | "missing_counterparty_email"
  | "missing_counterparty"
  | "missing_sql_connection"
  | "missing_email_service_config"
  | "invalid_recipient_email"
  | "email_delivery_service_error"
  | "missing_account_code"
  | "confirmation_required"
  | "sql_object_not_confirmed"
  | "missing_document_data"
  | "sql_api_error"
  | "unknown_error";

export function classifyFinanceError(input: {
  category?: string | null;
  message?: string | null;
}) {
  const normalizedCategory = (input.category || "").trim().toLowerCase();

  if (normalizedCategory) {
    return {
      code: normalizedCategory as FinanceErrorCategory,
      label: financeErrorLabel(normalizedCategory),
    };
  }

  const message = (input.message || "").trim();
  const normalizedMessage = message.toLowerCase();

  if (normalizedMessage.includes("does not have an email address")) {
    return {
      code: "missing_counterparty_email" as const,
      label: financeErrorLabel("missing_counterparty_email"),
    };
  }

  if (normalizedMessage.includes("must be selected before sync")) {
    return {
      code: "missing_counterparty" as const,
      label: financeErrorLabel("missing_counterparty"),
    };
  }

  if (normalizedMessage.includes("workspace sql credentials are not configured")) {
    return {
      code: "missing_sql_connection" as const,
      label: financeErrorLabel("missing_sql_connection"),
    };
  }

  if (normalizedMessage.includes("missing accountcode")) {
    return {
      code: "missing_account_code" as const,
      label: financeErrorLabel("missing_account_code"),
    };
  }

  if (
    normalizedMessage.includes("must be confirmed before sync") ||
    normalizedMessage.includes("requires accountant confirmation before sql sync") ||
    normalizedMessage.includes(
      "requires accountant or customer confirmation before sql sync",
    )
  ) {
    return {
      code: "confirmation_required" as const,
      label: financeErrorLabel("confirmation_required"),
    };
  }

  if (
    normalizedMessage.includes("not confirmed for sql") ||
    normalizedMessage.includes("sql object confirmation not found")
  ) {
    return {
      code: "sql_object_not_confirmed" as const,
      label: financeErrorLabel("sql_object_not_confirmed"),
    };
  }

  if (
    normalizedMessage.includes("document header is missing") ||
    normalizedMessage.includes("document not found")
  ) {
    return {
      code: "missing_document_data" as const,
      label: financeErrorLabel("missing_document_data"),
    };
  }

  if (
    normalizedMessage.includes("sql api") ||
    normalizedMessage.includes("api.sql.my") ||
    normalizedMessage.includes("dns lookup failed") ||
    normalizedMessage.includes("unable to connect") ||
    normalizedMessage.includes("status ")
  ) {
    return {
      code: "sql_api_error" as const,
      label: financeErrorLabel("sql_api_error"),
    };
  }

  return {
    code: "unknown_error" as const,
    label: financeErrorLabel("unknown_error"),
  };
}

export function classifyCustomerDeliveryError(input: {
  category?: string | null;
  message?: string | null;
}) {
  const normalizedCategory = (input.category || "").trim().toLowerCase();

  if (normalizedCategory) {
    return {
      code: normalizedCategory as FinanceErrorCategory,
      label: financeErrorLabel(normalizedCategory),
    };
  }

  const message = (input.message || "").trim();
  const normalizedMessage = message.toLowerCase();

  if (
    normalizedMessage.includes("does not have an email address") ||
    normalizedMessage.includes("customeremail")
  ) {
    return {
      code: "missing_counterparty_email" as const,
      label: financeErrorLabel("missing_counterparty_email"),
    };
  }

  if (normalizedMessage.includes("resend_api_key is missing")) {
    return {
      code: "missing_email_service_config" as const,
      label: financeErrorLabel("missing_email_service_config"),
    };
  }

  if (
    normalizedMessage.includes("invalid") &&
    normalizedMessage.includes("email")
  ) {
    return {
      code: "invalid_recipient_email" as const,
      label: financeErrorLabel("invalid_recipient_email"),
    };
  }

  if (
    normalizedMessage.includes("resend request failed") ||
    normalizedMessage.includes("fetch failed") ||
    normalizedMessage.includes("timeout") ||
    normalizedMessage.includes("api.resend.com")
  ) {
    return {
      code: "email_delivery_service_error" as const,
      label: financeErrorLabel("email_delivery_service_error"),
    };
  }

  return {
    code: "unknown_error" as const,
    label: financeErrorLabel("unknown_error"),
  };
}

export function financeErrorLabel(category?: string | null) {
  switch ((category || "").trim().toLowerCase()) {
    case "missing_counterparty_email":
      return "未配置客商邮箱";
    case "missing_counterparty":
      return "未选择客商";
    case "missing_sql_connection":
      return "未配置 SQL 连接";
    case "missing_email_service_config":
      return "未配置邮件服务";
    case "invalid_recipient_email":
      return "客户邮箱无效";
    case "email_delivery_service_error":
      return "邮件服务发送失败";
    case "missing_account_code":
      return "票据行缺少科目";
    case "confirmation_required":
      return "确认流程未完成";
    case "sql_object_not_confirmed":
      return "未确认目标 SQL 对象";
    case "missing_document_data":
      return "票据结构化数据缺失";
    case "sql_api_error":
      return "SQL 接口失败";
    default:
      return "未分类错误";
  }
}
