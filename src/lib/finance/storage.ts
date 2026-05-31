import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";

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
  const absolutePath = financeAbsoluteUploadPath(relativePath);
  return readFile(absolutePath);
}

export async function getFinanceUploadStats(relativePath: string) {
  const absolutePath = financeAbsoluteUploadPath(relativePath);
  return stat(absolutePath);
}
