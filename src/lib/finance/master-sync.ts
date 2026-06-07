import type {
  FinanceContactType,
  FinanceMasterSyncTriggerType,
  Prisma,
} from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { decryptSecret } from "@/lib/finance/crypto";
import { sqlGetSingle, sqlListAll } from "@/lib/finance/sql-api";

function asString(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeName(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function roleGroupKey(name: string, taxNo: string) {
  return taxNo ? `tax:${taxNo}` : `name:${normalizeName(name)}`;
}

function asDate(value: unknown) {
  if (typeof value !== "string" || !value.trim()) {
    return null;
  }

  const next = new Date(value);
  return Number.isNaN(next.getTime()) ? null : next;
}

function pickName(row: Record<string, unknown>) {
  return (
    asString(row.companyname) ||
    asString(row.name) ||
    asString(row.description) ||
    asString(row.code)
  );
}

function pickTaxNo(row: Record<string, unknown>) {
  return (
    asString(row.taxno) ||
    asString(row.gstregno) ||
    asString(row.registrationno) ||
    asString(row.brn)
  );
}

function pickContactEmail(row: Record<string, unknown>) {
  return asString(row.email) || asString(row.email1);
}

function pickPhone(row: Record<string, unknown>) {
  return asString(row.phone1) || asString(row.phone) || asString(row.mobile);
}

function getConnectionOrThrow(workspaceId: string) {
  return prisma.financeSqlConnection.findUnique({
    where: { workspaceId },
  }).then((connection) => {
    if (!connection) {
      throw new Error("Finance SQL connection has not been configured for this workspace.");
    }

    return connection;
  });
}

async function syncCompanyProfile(
  tx: Prisma.TransactionClient,
  workspaceId: string,
  payload: unknown,
) {
  const row = payload && typeof payload === "object" ? payload as Record<string, unknown> : {};
  const now = new Date();
  await tx.financeCompanyProfile.upsert({
    where: { workspaceId },
    create: {
      workspaceId,
      companyName: pickName(row) || null,
      registrationNo: asString(row.registrationno) || null,
      taxNo: pickTaxNo(row) || null,
      email: pickContactEmail(row) || null,
      phone: pickPhone(row) || null,
      addressLine1: asString(row.address1) || null,
      addressLine2: asString(row.address2) || null,
      postcode: asString(row.postcode) || null,
      city: asString(row.city) || null,
      state: asString(row.state) || null,
      country: asString(row.country) || null,
      sourceUpdatedAt: asDate(row.lastmodified) || null,
      rawPayload: JSON.stringify(payload),
      lastSyncedAt: now,
    },
    update: {
      companyName: pickName(row) || null,
      registrationNo: asString(row.registrationno) || null,
      taxNo: pickTaxNo(row) || null,
      email: pickContactEmail(row) || null,
      phone: pickPhone(row) || null,
      addressLine1: asString(row.address1) || null,
      addressLine2: asString(row.address2) || null,
      postcode: asString(row.postcode) || null,
      city: asString(row.city) || null,
      state: asString(row.state) || null,
      country: asString(row.country) || null,
      sourceUpdatedAt: asDate(row.lastmodified) || null,
      rawPayload: JSON.stringify(payload),
      lastSyncedAt: now,
    },
  });
}

async function syncContacts(
  tx: Prisma.TransactionClient,
  input: {
    workspaceId: string;
    contactType: FinanceContactType;
    rows: Record<string, unknown>[];
    sourceType: "CUSTOMER" | "SUPPLIER";
    sqlObjectType: "customer" | "supplier";
  },
) {
  const now = new Date();
  const seenCodes = new Set<string>();

  for (const row of input.rows) {
    const code = asString(row.code);
    if (!code) {
      continue;
    }

    seenCodes.add(code);
    const name = pickName(row) || code;
    const taxNo = pickTaxNo(row);

    await tx.financeContact.upsert({
      where: {
        workspaceId_contactType_code: {
          workspaceId: input.workspaceId,
          contactType: input.contactType,
          code,
        },
      },
      create: {
        workspaceId: input.workspaceId,
        contactType: input.contactType,
        code,
        name,
        phone: pickPhone(row) || null,
        email: pickContactEmail(row) || null,
        taxNo: taxNo || null,
        paymentTermCode: asString(row.term) || asString(row.terms) || null,
        currencyCode: asString(row.currencycode) || null,
        addressLine1: asString(row.address1) || null,
        addressLine2: asString(row.address2) || null,
        postcode: asString(row.postcode) || null,
        city: asString(row.city) || null,
        state: asString(row.state) || null,
        country: asString(row.country) || null,
        remark: asString(row.remark) || null,
        syncStatus: "SYNCED",
        sourceType: input.sourceType,
        sqlObjectType: input.sqlObjectType,
        sqlCode: code,
        normalizedName: normalizeName(name),
        roleGroupKey: roleGroupKey(name, taxNo),
        rawPayload: JSON.stringify(row),
        active: true,
        sourceUpdatedAt: asDate(row.lastmodified) || null,
        lastSyncedAt: now,
      },
      update: {
        name,
        phone: pickPhone(row) || null,
        email: pickContactEmail(row) || null,
        taxNo: taxNo || null,
        paymentTermCode: asString(row.term) || asString(row.terms) || null,
        currencyCode: asString(row.currencycode) || null,
        addressLine1: asString(row.address1) || null,
        addressLine2: asString(row.address2) || null,
        postcode: asString(row.postcode) || null,
        city: asString(row.city) || null,
        state: asString(row.state) || null,
        country: asString(row.country) || null,
        remark: asString(row.remark) || null,
        syncStatus: "SYNCED",
        sourceType: input.sourceType,
        sqlObjectType: input.sqlObjectType,
        sqlCode: code,
        normalizedName: normalizeName(name),
        roleGroupKey: roleGroupKey(name, taxNo),
        rawPayload: JSON.stringify(row),
        active: true,
        sourceUpdatedAt: asDate(row.lastmodified) || null,
        lastSyncedAt: now,
      },
    });
  }

  const stale = await tx.financeContact.updateMany({
    where: {
      workspaceId: input.workspaceId,
      contactType: input.contactType,
      code: {
        notIn: [...seenCodes],
      },
      active: true,
    },
    data: {
      active: false,
    },
  });

  return {
    syncedCount: seenCodes.size,
    deactivatedCount: stale.count,
  };
}

async function syncStockItems(
  tx: Prisma.TransactionClient,
  workspaceId: string,
  rows: Record<string, unknown>[],
) {
  const now = new Date();
  const seenCodes = new Set<string>();

  for (const row of rows) {
    const code = asString(row.code) || asString(row.itemcode);
    if (!code) {
      continue;
    }

    seenCodes.add(code);
    const description =
      asString(row.description) || asString(row.itemname) || asString(row.description2);
    await tx.financeStockItem.upsert({
      where: {
        workspaceId_code: {
          workspaceId,
          code,
        },
      },
      create: {
        workspaceId,
        docKey: asString(row.dockey) || null,
        code,
        description: description || null,
        uom: asString(row.uom) || null,
        taxCode: asString(row.tax) || null,
        salesAccount: asString(row.salesaccount) || asString(row.account) || null,
        purchaseAccount: asString(row.purchaseaccount) || null,
        normalizedName: description ? normalizeName(description) : null,
        rawPayload: JSON.stringify(row),
        active: true,
        sourceUpdatedAt: asDate(row.lastmodified) || null,
        lastSyncedAt: now,
      },
      update: {
        docKey: asString(row.dockey) || null,
        description: description || null,
        uom: asString(row.uom) || null,
        taxCode: asString(row.tax) || null,
        salesAccount: asString(row.salesaccount) || asString(row.account) || null,
        purchaseAccount: asString(row.purchaseaccount) || null,
        normalizedName: description ? normalizeName(description) : null,
        rawPayload: JSON.stringify(row),
        active: true,
        sourceUpdatedAt: asDate(row.lastmodified) || null,
        lastSyncedAt: now,
      },
    });
  }

  const stale = await tx.financeStockItem.updateMany({
    where: {
      workspaceId,
      code: { notIn: [...seenCodes] },
      active: true,
    },
    data: { active: false },
  });

  return {
    syncedCount: seenCodes.size,
    deactivatedCount: stale.count,
  };
}

async function syncTaxes(
  tx: Prisma.TransactionClient,
  workspaceId: string,
  rows: Record<string, unknown>[],
) {
  const now = new Date();
  const seenCodes = new Set<string>();

  for (const row of rows) {
    const code = asString(row.taxcode) || asString(row.code) || asString(row.tax);
    if (!code) {
      continue;
    }
    seenCodes.add(code);

    await tx.financeTaxCode.upsert({
      where: { workspaceId_code: { workspaceId, code } },
      create: {
        workspaceId,
        autoKey: asString(row.autokey) || null,
        code,
        description: asString(row.description) || null,
        rateText: asString(row.taxrate) || null,
        rawPayload: JSON.stringify(row),
        active: true,
        sourceUpdatedAt: asDate(row.lastmodified) || null,
        lastSyncedAt: now,
      },
      update: {
        autoKey: asString(row.autokey) || null,
        description: asString(row.description) || null,
        rateText: asString(row.taxrate) || null,
        rawPayload: JSON.stringify(row),
        active: true,
        sourceUpdatedAt: asDate(row.lastmodified) || null,
        lastSyncedAt: now,
      },
    });
  }

  const stale = await tx.financeTaxCode.updateMany({
    where: {
      workspaceId,
      code: { notIn: [...seenCodes] },
      active: true,
    },
    data: { active: false },
  });

  return {
    syncedCount: seenCodes.size,
    deactivatedCount: stale.count,
  };
}

async function syncTerms(
  tx: Prisma.TransactionClient,
  workspaceId: string,
  rows: Record<string, unknown>[],
) {
  const now = new Date();
  const seenCodes = new Set<string>();

  for (const row of rows) {
    const code = asString(row.code) || asString(row.termcode);
    if (!code) {
      continue;
    }

    seenCodes.add(code);
    await tx.financeTerm.upsert({
      where: { workspaceId_code: { workspaceId, code } },
      create: {
        workspaceId,
        code,
        description: asString(row.description) || null,
        rawPayload: JSON.stringify(row),
        active: true,
        sourceUpdatedAt: asDate(row.lastmodified) || null,
        lastSyncedAt: now,
      },
      update: {
        description: asString(row.description) || null,
        rawPayload: JSON.stringify(row),
        active: true,
        sourceUpdatedAt: asDate(row.lastmodified) || null,
        lastSyncedAt: now,
      },
    });
  }

  const stale = await tx.financeTerm.updateMany({
    where: {
      workspaceId,
      code: { notIn: [...seenCodes] },
      active: true,
    },
    data: { active: false },
  });

  return {
    syncedCount: seenCodes.size,
    deactivatedCount: stale.count,
  };
}

export async function verifyFinanceSqlConnection(input: {
  accessKey: string;
  secretKey: string;
}) {
  const profile = await sqlGetSingle(input.accessKey, input.secretKey, "/profile");
  return profile;
}

export async function runWorkspaceMasterSync(input: {
  workspaceId: string;
  requestedByUserId?: string | null;
  triggerType: FinanceMasterSyncTriggerType;
}) {
  const connection = await getConnectionOrThrow(input.workspaceId);
  const accessKey = decryptSecret(connection.accessKeyCiphertext);
  const secretKey = decryptSecret(connection.secretKeyCiphertext);
  const run = await prisma.financeMasterSyncRun.create({
    data: {
      workspaceId: input.workspaceId,
      triggerType: input.triggerType,
      requestedByUserId: input.requestedByUserId || null,
      status: "RUNNING",
    },
  });

  await prisma.financeSqlConnection.update({
    where: { workspaceId: input.workspaceId },
    data: {
      lastSyncStartedAt: run.startedAt,
      lastSyncStatus: "RUNNING",
      lastSyncError: null,
    },
  });

  try {
    const [profile, customers, suppliers, stockItems, taxes, terms] =
      await Promise.all([
        sqlGetSingle(accessKey, secretKey, "/profile"),
        sqlListAll(accessKey, secretKey, "/customer"),
        sqlListAll(accessKey, secretKey, "/supplier"),
        sqlListAll(accessKey, secretKey, "/stockitem"),
        sqlListAll(accessKey, secretKey, "/tax"),
        sqlListAll(accessKey, secretKey, "/terms"),
      ]);

    const summary = await prisma.$transaction(async (tx) => {
      await syncCompanyProfile(tx, input.workspaceId, profile);
      const customerResult = await syncContacts(tx, {
        workspaceId: input.workspaceId,
        contactType: "CUSTOMER",
        rows: customers,
        sourceType: "CUSTOMER",
        sqlObjectType: "customer",
      });
      const supplierResult = await syncContacts(tx, {
        workspaceId: input.workspaceId,
        contactType: "SUPPLIER",
        rows: suppliers,
        sourceType: "SUPPLIER",
        sqlObjectType: "supplier",
      });
      const stockResult = await syncStockItems(tx, input.workspaceId, stockItems);
      const taxResult = await syncTaxes(tx, input.workspaceId, taxes);
      const termsResult = await syncTerms(tx, input.workspaceId, terms);
      const finishedAt = new Date();
      const deactivatedCount =
        customerResult.deactivatedCount +
        supplierResult.deactivatedCount +
        stockResult.deactivatedCount +
        taxResult.deactivatedCount +
        termsResult.deactivatedCount;

      const updatedRun = await tx.financeMasterSyncRun.update({
        where: { id: run.id },
        data: {
          status: "SUCCEEDED",
          finishedAt,
          companyProfileCount: 1,
          customerCount: customerResult.syncedCount,
          supplierCount: supplierResult.syncedCount,
          stockItemCount: stockResult.syncedCount,
          taxCount: taxResult.syncedCount,
          termsCount: termsResult.syncedCount,
          deactivatedCount,
          rawSummaryJson: JSON.stringify({
            customers: customerResult,
            suppliers: supplierResult,
            stockItems: stockResult,
            taxes: taxResult,
            terms: termsResult,
          }),
        },
      });

      await tx.financeSqlConnection.update({
        where: { workspaceId: input.workspaceId },
        data: {
          lastSyncFinishedAt: finishedAt,
          lastSyncStatus: "SUCCEEDED",
          lastSyncError: null,
          lastVerifiedAt: finishedAt,
          lastVerifiedStatus: "SUCCEEDED",
          lastVerificationError: null,
        },
      });

      return updatedRun;
    });

    return summary;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown SQL master sync error.";
    const finishedAt = new Date();
    await prisma.$transaction([
      prisma.financeMasterSyncRun.update({
        where: { id: run.id },
        data: {
          status: "FAILED",
          finishedAt,
          errorMessage: message,
        },
      }),
      prisma.financeSqlConnection.update({
        where: { workspaceId: input.workspaceId },
        data: {
          lastSyncFinishedAt: finishedAt,
          lastSyncStatus: "FAILED",
          lastSyncError: message,
          lastVerifiedStatus: "FAILED",
          lastVerificationError: message,
        },
      }),
    ]);
    throw error;
  }
}
