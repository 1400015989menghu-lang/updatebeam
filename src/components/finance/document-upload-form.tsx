"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";

type DocumentUploadFormProps = {
  workspaceSlug: string;
  autoExtract?: boolean;
  redirectPath?: string;
  title?: string;
  description?: string;
  submitLabel?: string;
  defaultDocumentType?: "SALES_RECEIVABLE" | "PURCHASE_INVOICE";
  lockDocumentType?: boolean;
};

export function DocumentUploadForm({
  workspaceSlug,
  autoExtract = false,
  redirectPath,
  title = "Upload a PDF document",
  description = "PDF only for now. Sales documents follow the customer invoice route; purchase documents follow the supplier invoice route.",
  submitLabel = "Upload PDF",
  defaultDocumentType = "SALES_RECEIVABLE",
  lockDocumentType = false,
}: DocumentUploadFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [file, setFile] = useState<File | null>(null);
  const [documentType, setDocumentType] = useState<
    "SALES_RECEIVABLE" | "PURCHASE_INVOICE"
  >(defaultDocumentType);
  const [error, setError] = useState<string | null>(null);

  function upload() {
    if (!file) {
      setError("Choose a PDF file first.");
      return;
    }

    setError(null);

    startTransition(async () => {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("documentType", documentType);

      const response = await fetch(
        `/api/workspaces/${encodeURIComponent(workspaceSlug)}/finance/documents/upload`,
        {
          method: "POST",
          body: formData,
        },
      );
      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(
          typeof payload.error === "string"
            ? payload.error
            : "Failed to upload the PDF.",
        );
        return;
      }

      const documentId =
        typeof payload.document?.id === "string" ? payload.document.id : "";

      if (!documentId) {
        setError("Uploaded, but no document id was returned.");
        return;
      }

      if (autoExtract) {
        const extractResponse = await fetch(
          `/api/workspaces/${encodeURIComponent(workspaceSlug)}/finance/documents/${encodeURIComponent(documentId)}/extract`,
          {
            method: "POST",
          },
        );
        const extractPayload = await extractResponse.json().catch(() => ({}));

        if (!extractResponse.ok) {
          setError(
            typeof extractPayload.error === "string"
              ? extractPayload.error
              : "Uploaded, but AI extraction failed.",
          );
          return;
        }
      }

      const nextPath = redirectPath
        ? `${redirectPath}${redirectPath.includes("?") ? "&" : "?"}focusDocument=${encodeURIComponent(documentId)}`
        : `/app/workspaces/${encodeURIComponent(workspaceSlug)}/finance/documents/${encodeURIComponent(documentId)}`;

      router.push(nextPath);
      router.refresh();
    });
  }

  return (
    <div className="space-y-3 rounded-md border border-border bg-muted/40 p-4">
      <div>
        <div className="text-sm font-semibold text-foreground">{title}</div>
        <p className="mt-1 text-[13px] leading-5 text-muted-foreground">
          {description}
        </p>
      </div>
      {lockDocumentType ? (
        <div className="space-y-1.5 text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">
          Direction
          <div className="flex h-10 items-center rounded-md border border-input bg-card px-3 text-sm font-normal normal-case tracking-normal text-foreground">
            {documentType === "PURCHASE_INVOICE"
              ? "Purchase (supplier invoice)"
              : "Sales (customer invoice)"}
          </div>
        </div>
      ) : (
        <label className="block space-y-1.5 text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">
          Direction
          <select
            value={documentType}
            onChange={(event) =>
              setDocumentType(
                event.target.value as "SALES_RECEIVABLE" | "PURCHASE_INVOICE",
              )
            }
            className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm font-normal normal-case tracking-normal text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20"
          >
            <option value="SALES_RECEIVABLE">Sales (customer invoice)</option>
            <option value="PURCHASE_INVOICE">Purchase (supplier invoice)</option>
          </select>
        </label>
      )}
      <input
        type="file"
        accept="application/pdf"
        onChange={(event) => setFile(event.target.files?.[0] || null)}
        className="block w-full text-sm text-muted-foreground file:mr-3 file:rounded-md file:border-0 file:bg-primary file:px-3 file:py-2 file:text-sm file:font-medium file:text-primary-foreground hover:file:bg-primary/90"
      />
      <div className="flex items-center gap-3">
        <Button type="button" onClick={upload} disabled={!file || isPending}>
          {isPending ? "Uploading…" : submitLabel}
        </Button>
        {file ? (
          <span className="truncate text-[13px] text-muted-foreground">
            {file.name}
          </span>
        ) : null}
      </div>
      {error ? <p className="text-[13px] text-danger">{error}</p> : null}
    </div>
  );
}
