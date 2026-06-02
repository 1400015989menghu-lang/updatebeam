import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { put } from "@vercel/blob";

const FINANCE_UPLOAD_ROOT =
  process.env.FINANCE_UPLOAD_DIR ||
  path.join(process.cwd(), "data", "finance-uploads");

export function financeUploadRoot() {
  return FINANCE_UPLOAD_ROOT;
}

export function financeRelativeUploadPath(input: {
  workspaceId: string;
  documentId: string;
  originalName: string;
}) {
  const safeName =
    input.originalName
      .replace(/[^a-zA-Z0-9._-]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "") || `${input.documentId}.pdf`;

  return path.join(input.workspaceId, input.documentId, safeName);
}

export function financeAbsoluteUploadPath(relativePath: string) {
  return path.join(FINANCE_UPLOAD_ROOT, relativePath);
}

function shouldUseBlobStorage() {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

function isRemoteUploadPath(value: string) {
  return /^https?:\/\//i.test(value);
}

export async function saveFinancePdfUpload(input: {
  workspaceId: string;
  documentId: string;
  file: File;
}) {
  const relativePath = financeRelativeUploadPath({
    workspaceId: input.workspaceId,
    documentId: input.documentId,
    originalName: input.file.name,
  });
  const bytes = input.file.size;

  if (shouldUseBlobStorage()) {
    const blob = await put(relativePath, input.file, {
      access: "public",
      allowOverwrite: true,
      contentType: input.file.type || "application/pdf",
    });

    return {
      relativePath: blob.url,
      absolutePath: blob.url,
      bytes,
    };
  }

  const absolutePath = financeAbsoluteUploadPath(relativePath);

  await mkdir(path.dirname(absolutePath), { recursive: true });
  const buffer = Buffer.from(await input.file.arrayBuffer());
  await writeFile(absolutePath, buffer);

  return {
    relativePath,
    absolutePath,
    bytes: buffer.byteLength,
  };
}

export async function readFinanceUpload(relativePath: string) {
  if (isRemoteUploadPath(relativePath)) {
    const response = await fetch(relativePath);

    if (!response.ok) {
      throw new Error(`Failed to read uploaded document: ${response.status}.`);
    }

    return Buffer.from(await response.arrayBuffer());
  }

  const absolutePath = financeAbsoluteUploadPath(relativePath);
  return readFile(absolutePath);
}

export async function readFinanceUploadBytes(relativePath: string) {
  return readFinanceUpload(relativePath);
}

export async function getFinanceUploadStats(relativePath: string) {
  if (isRemoteUploadPath(relativePath)) {
    const response = await fetch(relativePath, { method: "HEAD" });

    if (!response.ok) {
      throw new Error(`Failed to inspect uploaded document: ${response.status}.`);
    }

    return {
      size: Number(response.headers.get("content-length") || 0),
    };
  }

  const absolutePath = financeAbsoluteUploadPath(relativePath);
  return stat(absolutePath);
}
