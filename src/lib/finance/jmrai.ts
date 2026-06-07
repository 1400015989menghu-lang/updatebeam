import { readFile } from "node:fs/promises";

import { loadDemoExtractionFixture } from "@/lib/finance/demo-extraction-fixtures";

const DEFAULT_BASE_URL = "https://jmrai.net";
const DEFAULT_MODEL = process.env.JMRAI_MODEL || "gpt-5.5";

type FinanceExtractionLine = {
  seq: number;
  item_code: string | null;
  description: string;
  qty: number | null;
  unit_price: number | null;
  amount: number;
  tax_code: string | null;
  tax_rate: string | null;
  account_code: string | null;
};

export type FinanceExtractionResult = {
  workspace_company_match: "seller" | "buyer" | "unknown";
  seller_name: string | null;
  seller_tax_no: string | null;
  buyer_name: string | null;
  buyer_tax_no: string | null;
  invoice_number: string | null;
  invoice_date: string | null;
  due_date: string | null;
  currency_code: string | null;
  summary_description: string | null;
  subtotal_amount: number | null;
  tax_amount: number | null;
  total_amount: number | null;
  suggested_customer_name: string | null;
  suggested_sql_object: "customerinvoice" | "supplierinvoice" | "unknown";
  risk_flags: string[];
  confidence_score: number;
  line_items: FinanceExtractionLine[];
};

type OpenAiCompatibleResponse = {
  output?: Array<{
    type?: string;
    content?: Array<{
      type?: string;
      text?: string;
      refusal?: string;
    }>;
  }>;
  error?: {
    message?: string;
  };
};

function getJmraiApiKey() {
  const key = process.env.JMRAI_API_KEY;
  if (!key) {
    throw new Error("JMRAI_API_KEY is required for finance PDF extraction.");
  }

  return key;
}

function getJmraiBaseUrl() {
  return process.env.JMRAI_BASE_URL?.replace(/\/+$/g, "") || DEFAULT_BASE_URL;
}

async function jmraiFetch<T>(path: string, init: RequestInit) {
  const response = await fetch(`${getJmraiBaseUrl()}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${getJmraiApiKey()}`,
      ...(init.headers || {}),
    },
  });
  const text = await response.text();
  let json: T | null = null;

  try {
    json = text ? (JSON.parse(text) as T) : null;
  } catch {
    json = null;
  }

  if (!response.ok) {
    const message =
      (json &&
        typeof json === "object" &&
        json &&
        "error" in (json as Record<string, unknown>) &&
        typeof (json as { error?: { message?: string } }).error?.message ===
          "string" &&
        (json as { error?: { message?: string } }).error?.message) ||
      text ||
      `JMRAI request failed with status ${response.status}.`;

    throw new Error(message);
  }

  return json as T;
}

function extractResponseText(payload: OpenAiCompatibleResponse) {
  for (const item of payload.output || []) {
    for (const content of item.content || []) {
      if (content.type === "output_text" && typeof content.text === "string") {
        return content.text;
      }

      if (typeof content.text === "string") {
        return content.text;
      }

      if (typeof content.refusal === "string" && content.refusal) {
        throw new Error(`AI extraction refused: ${content.refusal}`);
      }
    }
  }

  throw new Error("JMRAI response did not contain extractable text.");
}

function buildExtractionPrompt(input: {
  workspaceCompanyName?: string | null;
  workspaceCompanyTaxNo?: string | null;
}) {
  return [
    "You extract finance invoice data from PDF files into strict JSON for SQL Account mapping.",
    "The document may be a sales receivable invoice or a purchase payable invoice.",
    "Keep line items as accounting-style lines with description, amount, optional item code, optional tax code, and optional account code.",
    "Do not invent facts.",
    `Current workspace company name: ${input.workspaceCompanyName || "unknown"}.`,
    `Current workspace tax no: ${input.workspaceCompanyTaxNo || "unknown"}.`,
    "Determine whether the workspace company is the seller, buyer, or cannot be determined.",
    "Return JSON only, with no markdown fences or commentary.",
    "Use exactly this schema:",
    JSON.stringify(
      {
        workspace_company_match: "seller | buyer | unknown",
        seller_name: "string | null",
        seller_tax_no: "string | null",
        buyer_name: "string | null",
        buyer_tax_no: "string | null",
        invoice_number: "string | null",
        invoice_date: "YYYY-MM-DD | null",
        due_date: "YYYY-MM-DD | null",
        currency_code: "string | null",
        summary_description: "string | null",
        subtotal_amount: "number | null",
        tax_amount: "number | null",
        total_amount: "number | null",
        suggested_customer_name: "string | null",
        suggested_sql_object: "customerinvoice | supplierinvoice | unknown",
        risk_flags: ["string"],
        confidence_score: "number 0-1",
        line_items: [
          {
            seq: 1,
            item_code: "string | null",
            description: "string",
            qty: "number | null",
            unit_price: "number | null",
            amount: "number",
            tax_code: "string | null",
            tax_rate: "string | null",
            account_code: "string | null",
          },
        ],
      },
      null,
      2,
    ),
  ].join("\n");
}

export async function extractFinancePdfWithJmrai(input: {
  absoluteFilePath?: string;
  fileBytes?: Buffer;
  filename: string;
  workspaceCompanyName?: string | null;
  workspaceCompanyTaxNo?: string | null;
}) {
  if (!process.env.JMRAI_API_KEY) {
    const fixture = loadDemoExtractionFixture(input.filename);
    if (fixture) {
      return fixture;
    }
  }

  const fileBytes = input.fileBytes || (
    input.absoluteFilePath ? await readFile(input.absoluteFilePath) : null
  );

  if (!fileBytes) {
    throw new Error("A finance PDF file is required for extraction.");
  }

  const base64Pdf = fileBytes.toString("base64");

  const response = await jmraiFetch<OpenAiCompatibleResponse>("/v1/responses", {
    method: "POST",
    body: JSON.stringify({
      model: DEFAULT_MODEL,
      input: [
        {
          role: "user",
          content: [
            {
              type: "input_text",
              text: buildExtractionPrompt({
                workspaceCompanyName: input.workspaceCompanyName,
                workspaceCompanyTaxNo: input.workspaceCompanyTaxNo,
              }),
            },
            {
              type: "input_file",
              filename: input.filename,
              file_data: `data:application/pdf;base64,${base64Pdf}`,
            },
          ],
        },
      ],
      max_output_tokens: 4000,
    }),
  });

  const parsed = JSON.parse(
    extractResponseText(response),
  ) as FinanceExtractionResult;

  return parsed;
}
