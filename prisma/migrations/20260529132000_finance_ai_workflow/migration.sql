-- CreateTable
CREATE TABLE "FinanceSqlConnection" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workspaceId" TEXT NOT NULL,
    "accessKeyCiphertext" TEXT NOT NULL,
    "secretKeyCiphertext" TEXT NOT NULL,
    "syncEnabled" BOOLEAN NOT NULL DEFAULT true,
    "syncIntervalMinutes" INTEGER NOT NULL DEFAULT 60,
    "lastVerifiedAt" DATETIME,
    "lastVerifiedStatus" TEXT,
    "lastVerificationError" TEXT,
    "lastSyncStartedAt" DATETIME,
    "lastSyncFinishedAt" DATETIME,
    "lastSyncStatus" TEXT,
    "lastSyncError" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "FinanceSqlConnection_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "FinanceCompanyProfile" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workspaceId" TEXT NOT NULL,
    "companyName" TEXT,
    "registrationNo" TEXT,
    "taxNo" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "addressLine1" TEXT,
    "addressLine2" TEXT,
    "postcode" TEXT,
    "city" TEXT,
    "state" TEXT,
    "country" TEXT,
    "sourceUpdatedAt" DATETIME,
    "rawPayload" TEXT,
    "lastSyncedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "FinanceCompanyProfile_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "FinanceMasterSyncRun" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workspaceId" TEXT NOT NULL,
    "triggerType" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'RUNNING',
    "requestedByUserId" TEXT,
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" DATETIME,
    "errorMessage" TEXT,
    "companyProfileCount" INTEGER NOT NULL DEFAULT 0,
    "customerCount" INTEGER NOT NULL DEFAULT 0,
    "supplierCount" INTEGER NOT NULL DEFAULT 0,
    "stockItemCount" INTEGER NOT NULL DEFAULT 0,
    "taxCount" INTEGER NOT NULL DEFAULT 0,
    "termsCount" INTEGER NOT NULL DEFAULT 0,
    "deactivatedCount" INTEGER NOT NULL DEFAULT 0,
    "rawSummaryJson" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "FinanceMasterSyncRun_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "FinanceContact" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workspaceId" TEXT NOT NULL,
    "contactType" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "email" TEXT,
    "taxNo" TEXT,
    "paymentTermCode" TEXT,
    "currencyCode" TEXT,
    "addressLine1" TEXT,
    "addressLine2" TEXT,
    "postcode" TEXT,
    "city" TEXT,
    "state" TEXT,
    "country" TEXT,
    "remark" TEXT,
    "syncStatus" TEXT NOT NULL DEFAULT 'DRAFT',
    "sourceType" TEXT NOT NULL DEFAULT 'CUSTOMER',
    "sqlObjectType" TEXT,
    "sqlCode" TEXT,
    "normalizedName" TEXT,
    "roleGroupKey" TEXT,
    "rawPayload" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sourceUpdatedAt" DATETIME,
    "lastSyncedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "FinanceContact_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "FinanceContactSyncLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workspaceId" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "requestPayload" TEXT,
    "responsePayload" TEXT,
    "errorMessage" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FinanceContactSyncLog_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "FinanceContactSyncLog_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "FinanceContact" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "FinanceDocument" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workspaceId" TEXT NOT NULL,
    "documentType" TEXT NOT NULL,
    "sourceFileName" TEXT NOT NULL,
    "sourceFileUrl" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "uploadedByUserId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'UPLOADED',
    "reviewMode" TEXT NOT NULL DEFAULT 'INTERNAL',
    "currentStep" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "FinanceDocument_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "FinanceDocumentExtraction" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "documentId" TEXT NOT NULL,
    "ocrText" TEXT,
    "structuredJson" TEXT,
    "confidenceScore" REAL,
    "riskFlagsJson" TEXT,
    "modelName" TEXT,
    "extractionVersion" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FinanceDocumentExtraction_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "FinanceDocument" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "FinanceDocumentHeader" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "documentId" TEXT NOT NULL,
    "partyContactId" TEXT,
    "docNo" TEXT,
    "docDate" DATETIME,
    "postDate" DATETIME,
    "taxDate" DATETIME,
    "currencyCode" TEXT,
    "description" TEXT,
    "paymentTermCode" TEXT,
    "taxCode" TEXT,
    "subtotalAmount" DECIMAL,
    "taxAmount" DECIMAL,
    "totalAmount" DECIMAL,
    "resolvedSqlObjectType" TEXT,
    "businessDirection" TEXT NOT NULL DEFAULT 'UNKNOWN',
    "counterpartyRole" TEXT NOT NULL DEFAULT 'UNKNOWN',
    "businessConfirmationStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "businessConfirmedByUserId" TEXT,
    "businessConfirmedAt" DATETIME,
    "confirmedByUserId" TEXT,
    "confirmedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "FinanceDocumentHeader_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "FinanceDocument" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "FinanceDocumentHeader_partyContactId_fkey" FOREIGN KEY ("partyContactId") REFERENCES "FinanceContact" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "FinanceDocumentLineItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "documentId" TEXT NOT NULL,
    "seq" INTEGER NOT NULL,
    "itemCode" TEXT,
    "description" TEXT,
    "qty" DECIMAL,
    "uom" TEXT,
    "unitPrice" DECIMAL,
    "discountText" TEXT,
    "taxCode" TEXT,
    "taxRateText" TEXT,
    "taxInclusive" BOOLEAN NOT NULL DEFAULT false,
    "amount" DECIMAL,
    "accountCode" TEXT,
    "rawJson" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "FinanceDocumentLineItem_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "FinanceDocument" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "FinanceApprovalTask" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "documentId" TEXT NOT NULL,
    "approvalType" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "assignedToUserId" TEXT,
    "customerEmail" TEXT,
    "customerToken" TEXT,
    "decision" TEXT,
    "comment" TEXT,
    "decidedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "FinanceApprovalTask_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "FinanceDocument" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "FinanceSqlSyncJob" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workspaceId" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "sqlObjectType" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "attemptCount" INTEGER NOT NULL DEFAULT 0,
    "nextRetryAt" DATETIME,
    "lastErrorMessage" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" DATETIME,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "FinanceSqlSyncJob_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "FinanceStockItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workspaceId" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL DEFAULT 'STOCKITEM',
    "docKey" TEXT,
    "code" TEXT NOT NULL,
    "description" TEXT,
    "uom" TEXT,
    "taxCode" TEXT,
    "salesAccount" TEXT,
    "purchaseAccount" TEXT,
    "normalizedName" TEXT,
    "rawPayload" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sourceUpdatedAt" DATETIME,
    "lastSyncedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "FinanceStockItem_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "FinanceTaxCode" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workspaceId" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL DEFAULT 'TAX',
    "autoKey" TEXT,
    "code" TEXT NOT NULL,
    "description" TEXT,
    "rateText" TEXT,
    "rawPayload" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sourceUpdatedAt" DATETIME,
    "lastSyncedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "FinanceTaxCode_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "FinanceTerm" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workspaceId" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL DEFAULT 'TERMS',
    "code" TEXT NOT NULL,
    "description" TEXT,
    "rawPayload" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sourceUpdatedAt" DATETIME,
    "lastSyncedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "FinanceTerm_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "FinanceSqlSyncLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "jobId" TEXT NOT NULL,
    "requestPayload" TEXT,
    "responsePayload" TEXT,
    "httpStatus" INTEGER,
    "resultStatus" TEXT NOT NULL,
    "errorCategory" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FinanceSqlSyncLog_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "FinanceSqlSyncJob" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "FinanceAiChatSession" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workspaceId" TEXT NOT NULL,
    "createdByUserId" TEXT,
    "title" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "FinanceAiChatSession_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "FinanceAiChatMessage" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sessionId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "citationsJson" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FinanceAiChatMessage_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "FinanceAiChatSession" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "FinanceSqlConnection_workspaceId_key" ON "FinanceSqlConnection"("workspaceId");

-- CreateIndex
CREATE UNIQUE INDEX "FinanceCompanyProfile_workspaceId_key" ON "FinanceCompanyProfile"("workspaceId");

-- CreateIndex
CREATE INDEX "FinanceMasterSyncRun_workspaceId_createdAt_idx" ON "FinanceMasterSyncRun"("workspaceId", "createdAt");

-- CreateIndex
CREATE INDEX "FinanceMasterSyncRun_workspaceId_status_startedAt_idx" ON "FinanceMasterSyncRun"("workspaceId", "status", "startedAt");

-- CreateIndex
CREATE INDEX "FinanceContact_workspaceId_syncStatus_idx" ON "FinanceContact"("workspaceId", "syncStatus");

-- CreateIndex
CREATE INDEX "FinanceContact_workspaceId_name_idx" ON "FinanceContact"("workspaceId", "name");

-- CreateIndex
CREATE INDEX "FinanceContact_workspaceId_roleGroupKey_idx" ON "FinanceContact"("workspaceId", "roleGroupKey");

-- CreateIndex
CREATE UNIQUE INDEX "FinanceContact_workspaceId_contactType_code_key" ON "FinanceContact"("workspaceId", "contactType", "code");

-- CreateIndex
CREATE INDEX "FinanceContactSyncLog_workspaceId_createdAt_idx" ON "FinanceContactSyncLog"("workspaceId", "createdAt");

-- CreateIndex
CREATE INDEX "FinanceContactSyncLog_contactId_createdAt_idx" ON "FinanceContactSyncLog"("contactId", "createdAt");

-- CreateIndex
CREATE INDEX "FinanceDocument_workspaceId_status_createdAt_idx" ON "FinanceDocument"("workspaceId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "FinanceDocument_workspaceId_documentType_createdAt_idx" ON "FinanceDocument"("workspaceId", "documentType", "createdAt");

-- CreateIndex
CREATE INDEX "FinanceDocumentExtraction_documentId_createdAt_idx" ON "FinanceDocumentExtraction"("documentId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "FinanceDocumentHeader_documentId_key" ON "FinanceDocumentHeader"("documentId");

-- CreateIndex
CREATE INDEX "FinanceDocumentHeader_partyContactId_idx" ON "FinanceDocumentHeader"("partyContactId");

-- CreateIndex
CREATE INDEX "FinanceDocumentHeader_docNo_idx" ON "FinanceDocumentHeader"("docNo");

-- CreateIndex
CREATE INDEX "FinanceDocumentLineItem_documentId_seq_idx" ON "FinanceDocumentLineItem"("documentId", "seq");

-- CreateIndex
CREATE UNIQUE INDEX "FinanceApprovalTask_customerToken_key" ON "FinanceApprovalTask"("customerToken");

-- CreateIndex
CREATE INDEX "FinanceApprovalTask_documentId_status_createdAt_idx" ON "FinanceApprovalTask"("documentId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "FinanceApprovalTask_customerToken_idx" ON "FinanceApprovalTask"("customerToken");

-- CreateIndex
CREATE INDEX "FinanceSqlSyncJob_workspaceId_status_createdAt_idx" ON "FinanceSqlSyncJob"("workspaceId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "FinanceSqlSyncJob_entityType_entityId_idx" ON "FinanceSqlSyncJob"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "FinanceStockItem_workspaceId_active_idx" ON "FinanceStockItem"("workspaceId", "active");

-- CreateIndex
CREATE INDEX "FinanceStockItem_workspaceId_normalizedName_idx" ON "FinanceStockItem"("workspaceId", "normalizedName");

-- CreateIndex
CREATE UNIQUE INDEX "FinanceStockItem_workspaceId_code_key" ON "FinanceStockItem"("workspaceId", "code");

-- CreateIndex
CREATE INDEX "FinanceTaxCode_workspaceId_active_idx" ON "FinanceTaxCode"("workspaceId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "FinanceTaxCode_workspaceId_code_key" ON "FinanceTaxCode"("workspaceId", "code");

-- CreateIndex
CREATE INDEX "FinanceTerm_workspaceId_active_idx" ON "FinanceTerm"("workspaceId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "FinanceTerm_workspaceId_code_key" ON "FinanceTerm"("workspaceId", "code");

-- CreateIndex
CREATE INDEX "FinanceSqlSyncLog_jobId_createdAt_idx" ON "FinanceSqlSyncLog"("jobId", "createdAt");

-- CreateIndex
CREATE INDEX "FinanceAiChatSession_workspaceId_createdAt_idx" ON "FinanceAiChatSession"("workspaceId", "createdAt");

-- CreateIndex
CREATE INDEX "FinanceAiChatMessage_sessionId_createdAt_idx" ON "FinanceAiChatMessage"("sessionId", "createdAt");
