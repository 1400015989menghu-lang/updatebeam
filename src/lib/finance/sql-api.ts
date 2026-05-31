import { createHash, createHmac } from "node:crypto";

import { DEMO_SQL_ACCESS_KEY_PREFIX } from "@/lib/finance/sql-mode";

const SQL_API_BASE_URL = "https://api.sql.my";
const SQL_API_HOST = "api.sql.my";
const SQL_API_REGION = "ap-southeast-1";
const SQL_API_SERVICE = "execute-api";
const DEFAULT_TIMEOUT_MS = 15_000;

type QueryValue = string | number | boolean | null | undefined;

type DemoMasterRecord = Record<string, unknown>;

function sha256Hex(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

function hmac(key: Buffer | string, value: string) {
  return createHmac("sha256", key).update(value).digest();
}

function isoTimestamp(date: Date) {
  return date.toISOString().replace(/[:-]|\.\d{3}/g, "");
}

function datestamp(date: Date) {
  return isoTimestamp(date).slice(0, 8);
}

function canonicalQueryString(query: Record<string, QueryValue> | undefined) {
  if (!query) {
    return "";
  }

  return Object.entries(query)
    .filter(([, value]) => value !== undefined && value !== null)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => {
      const encodedKey = encodeURIComponent(key);
      const encodedValue = encodeURIComponent(String(value));
      return `${encodedKey}=${encodedValue}`;
    })
    .join("&");
}

function isDemoSqlRequest(accessKey: string) {
  return accessKey.startsWith(DEMO_SQL_ACCESS_KEY_PREFIX);
}

function normalizeSqlPath(path: string) {
  if (path === "/") {
    return path;
  }

  return path.endsWith("/") ? path.slice(0, -1) : path;
}

function buildDemoDocKey(docNo: string) {
  const digest = createHash("sha256").update(docNo).digest("hex");
  return `${parseInt(digest.slice(0, 8), 16)}`;
}

function demoMasterData(path: string): DemoMasterRecord[] | null {
  switch (path) {
    case "/customer":
      return [
        {
          code: "CUST-DEMO-001",
          companyname: "Acme Hotel Kuala Lumpur",
          email: "finance@acme-hotel.demo",
          termscode: "30D",
          currencycode: "MYR",
        },
        {
          code: "CUST-DEMO-002",
          companyname: "Blue Palm Resort",
          email: "",
          termscode: "30D",
          currencycode: "MYR",
        },
      ];
    case "/supplier":
      return [
        {
          code: "SUP-DEMO-001",
          companyname: "Best Supplies Manufacturing",
          email: "ap@best-supplies.demo",
          termscode: "30D",
          currencycode: "MYR",
        },
      ];
    case "/stockitem":
      return [
        {
          code: "ISCT",
          description: "Demo hospitality item",
          salesaccount: "400-0000",
          purchaseaccount: "500-0000",
          taxcode: "SR",
        },
      ];
    case "/account":
      return [
        {
          code: "400-0000",
          description: "Sales revenue",
        },
        {
          code: "500-0000",
          description: "Purchases",
        },
      ];
    case "/tax":
      return [
        {
          code: "SR",
          taxrate: 6,
          description: "Sales and service tax 6%",
        },
      ];
    case "/terms":
      return [
        {
          code: "30D",
          description: "30 days",
        },
      ];
    default:
      return null;
  }
}

function buildDemoSqlResponse(input: {
  method: "GET" | "POST";
  path: string;
  query?: Record<string, QueryValue>;
  body?: unknown;
}) {
  const normalizedPath = normalizeSqlPath(input.path);
  const docNoFromBody =
    input.body &&
    typeof input.body === "object" &&
    typeof (input.body as Record<string, unknown>).docno === "string"
      ? String((input.body as Record<string, unknown>).docno)
      : null;
  const docNoFromQuery =
    typeof input.query?.docno === "string" ? input.query.docno : null;
  const docNo = docNoFromBody || docNoFromQuery || "DEMO-DOCNO";
  const docKey = buildDemoDocKey(docNo);

  if (input.method === "GET" && normalizedPath === "/version") {
    const json = {
      version: "demo-sql-api",
      mode: "local-demo",
    };

    return { status: 200, text: JSON.stringify(json), json };
  }

  const masterData = input.method === "GET" ? demoMasterData(normalizedPath) : null;
  if (masterData) {
    return {
      status: 200,
      text: JSON.stringify(masterData),
      json: masterData,
    };
  }

  if (
    ["/customerinvoice", "/purchaseinvoice", "/supplierinvoice"].includes(
      normalizedPath,
    )
  ) {
    if (input.method === "POST") {
      const json = {
        docno: docNo,
        dockey: docKey,
        status: "DEMO_POSTED",
      };

      return {
        status: 200,
        text: JSON.stringify(json),
        json,
      };
    }

    const json = {
      docno: docNo,
      dockey: docKey,
      status: "DEMO_VERIFIED",
      items: [],
    };

    return {
      status: 200,
      text: JSON.stringify(json),
      json,
    };
  }

  const json = {
    ok: true,
    demo: true,
    path: normalizedPath,
  };

  return {
    status: 200,
    text: JSON.stringify(json),
    json,
  };
}

function getSigningKey(secretKey: string, scopeDate: string) {
  const dateKey = hmac(`AWS4${secretKey}`, scopeDate);
  const regionKey = hmac(dateKey, SQL_API_REGION);
  const serviceKey = hmac(regionKey, SQL_API_SERVICE);
  return hmac(serviceKey, "aws4_request");
}

function buildAuthorizationHeader(input: {
  accessKey: string;
  secretKey: string;
  method: string;
  path: string;
  query?: Record<string, QueryValue>;
  body?: string;
  now?: Date;
}) {
  const now = input.now || new Date();
  const amzDate = isoTimestamp(now);
  const scopeDate = datestamp(now);
  const queryString = canonicalQueryString(input.query);
  const payload = input.body || "";
  const payloadHash = sha256Hex(payload);

  const canonicalHeaders = [
    `content-type:application/json`,
    `host:${SQL_API_HOST}`,
    `x-amz-content-sha256:${payloadHash}`,
    `x-amz-date:${amzDate}`,
  ].join("\n");
  const signedHeaders = "content-type;host;x-amz-content-sha256;x-amz-date";
  const canonicalRequest = [
    input.method.toUpperCase(),
    input.path,
    queryString,
    `${canonicalHeaders}\n`,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const credentialScope = `${scopeDate}/${SQL_API_REGION}/${SQL_API_SERVICE}/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const signature = createHmac(
    "sha256",
    getSigningKey(input.secretKey, scopeDate),
  )
    .update(stringToSign)
    .digest("hex");

  const authorization = [
    "AWS4-HMAC-SHA256",
    `Credential=${input.accessKey}/${credentialScope},`,
    `SignedHeaders=${signedHeaders},`,
    `Signature=${signature}`,
  ].join(" ");

  return {
    amzDate,
    payloadHash,
    authorization,
  };
}

export async function sqlSignedRequest(input: {
  accessKey: string;
  secretKey: string;
  method: "GET" | "POST";
  path: string;
  query?: Record<string, QueryValue>;
  body?: unknown;
}) {
  if (isDemoSqlRequest(input.accessKey)) {
    return buildDemoSqlResponse(input);
  }

  const body =
    input.body === undefined ? "" : JSON.stringify(input.body, null, 0);
  const { amzDate, payloadHash, authorization } = buildAuthorizationHeader({
    accessKey: input.accessKey,
    secretKey: input.secretKey,
    method: input.method,
    path: input.path,
    query: input.query,
    body,
  });
  const queryString = canonicalQueryString(input.query);
  const url = `${SQL_API_BASE_URL}${input.path}${queryString ? `?${queryString}` : ""}`;
  const timeoutMs = Number.parseInt(process.env.SQL_API_TIMEOUT_MS || "", 10);
  const effectiveTimeoutMs =
    Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : DEFAULT_TIMEOUT_MS;

  let response: Response;

  try {
    response = await fetch(url, {
      method: input.method,
      headers: {
        Authorization: authorization,
        "Content-Type": "application/json",
        Host: SQL_API_HOST,
        "X-Amz-Content-Sha256": payloadHash,
        "X-Amz-Date": amzDate,
      },
      body: input.method === "GET" ? undefined : body,
      cache: "no-store",
      signal: AbortSignal.timeout(effectiveTimeoutMs),
    });
  } catch (error) {
    throw new Error(formatSqlNetworkError(error, effectiveTimeoutMs));
  }

  const text = await response.text();
  let json: unknown = null;

  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }

  if (!response.ok) {
    let message = `SQL API request failed with status ${response.status}.`;

    if (
      json &&
      typeof json === "object" &&
      "error" in json &&
      typeof json.error === "string" &&
      json.error
    ) {
      message = json.error;
    } else if (text) {
      message = text;
    }

    throw new Error(message);
  }

  return {
    status: response.status,
    text,
    json,
  };
}

function formatSqlNetworkError(error: unknown, timeoutMs: number) {
  const timeoutSeconds = Math.ceil(timeoutMs / 1000);

  if (!error || typeof error !== "object") {
    return `SQL API network request failed before a response was received from ${SQL_API_HOST}.`;
  }

  const errorRecord = error as {
    name?: string;
    message?: string;
    cause?: {
      code?: string;
      message?: string;
    };
  };

  if (errorRecord.name === "TimeoutError") {
    return `Unable to reach SQL API host ${SQL_API_HOST} within ${timeoutSeconds}s. Check whether this runtime can connect to api.sql.my:443.`;
  }

  const causeCode = errorRecord.cause?.code || "";
  const causeMessage = errorRecord.cause?.message || errorRecord.message || "";

  if (causeCode === "UND_ERR_CONNECT_TIMEOUT") {
    return `Unable to connect to SQL API host ${SQL_API_HOST}:443 within ${timeoutSeconds}s. This usually means the current runtime cannot reach api.sql.my over the network.`;
  }

  if (causeCode === "ECONNREFUSED") {
    return `SQL API host ${SQL_API_HOST}:443 refused the connection.`;
  }

  if (causeCode === "ENOTFOUND") {
    return `DNS lookup failed for SQL API host ${SQL_API_HOST}.`;
  }

  if (causeMessage) {
    return `SQL API network request failed before a response was received from ${SQL_API_HOST}: ${causeMessage}`;
  }

  return `SQL API network request failed before a response was received from ${SQL_API_HOST}.`;
}

function coerceArray(payload: unknown): Record<string, unknown>[] {
  if (Array.isArray(payload)) {
    return payload.filter(
      (item): item is Record<string, unknown> =>
        Boolean(item) && typeof item === "object" && !Array.isArray(item),
    );
  }

  if (payload && typeof payload === "object") {
    const record = payload as Record<string, unknown>;

    for (const key of ["data", "items", "results", "value"]) {
      if (Array.isArray(record[key])) {
        return record[key].filter(
          (item): item is Record<string, unknown> =>
            Boolean(item) && typeof item === "object" && !Array.isArray(item),
        );
      }
    }
  }

  return [];
}

export async function sqlGetSingle(
  accessKey: string,
  secretKey: string,
  path: string,
) {
  const response = await sqlSignedRequest({
    accessKey,
    secretKey,
    method: "GET",
    path,
  });

  return response.json;
}

export async function sqlListAll(
  accessKey: string,
  secretKey: string,
  path: string,
  pageSize = 50,
) {
  const allRows: Record<string, unknown>[] = [];

  for (let offset = 0; offset < 10000; offset += pageSize) {
    const response = await sqlSignedRequest({
      accessKey,
      secretKey,
      method: "GET",
      path,
      query: { offset },
    });
    const rows = coerceArray(response.json);
    allRows.push(...rows);

    if (rows.length < pageSize) {
      break;
    }
  }

  return allRows;
}
