import type {
  FinanceAutomationPolicy,
  FinanceContact,
  FinanceHighRiskConfirmationMode,
  FinanceRiskLevel,
  FinanceSyncDecision,
} from "@prisma/client";

import type { FinanceExtractionResult } from "@/lib/finance/jmrai";
import { prisma } from "@/lib/prisma";

export type WorkspaceAutomationPolicy = {
  normalRequiresAccountantConfirmation: boolean;
  highRiskRequiresConfirmation: boolean;
  highRiskConfirmationMode: FinanceHighRiskConfirmationMode;
  highAmountThreshold: number;
  lowConfidenceThreshold: number;
  duplicateCheckEnabled: boolean;
  missingMappingBlocksAutoSync: boolean;
};

export type FinanceDecisionAssessment = {
  riskLevel: FinanceRiskLevel;
  riskReasons: string[];
  syncDecision: FinanceSyncDecision;
  policySnapshot: WorkspaceAutomationPolicy;
};

const DEFAULT_POLICY: WorkspaceAutomationPolicy = {
  normalRequiresAccountantConfirmation: false,
  highRiskRequiresConfirmation: true,
  highRiskConfirmationMode: "ACCOUNTANT_OR_CUSTOMER",
  highAmountThreshold: 5000,
  lowConfidenceThreshold: 0.75,
  duplicateCheckEnabled: true,
  missingMappingBlocksAutoSync: true,
};

function toPolicySnapshot(
  policy: FinanceAutomationPolicy | null | undefined,
): WorkspaceAutomationPolicy {
  if (!policy) {
    return { ...DEFAULT_POLICY };
  }

  return {
    normalRequiresAccountantConfirmation:
      policy.normalRequiresAccountantConfirmation,
    highRiskRequiresConfirmation: policy.highRiskRequiresConfirmation,
    highRiskConfirmationMode: policy.highRiskConfirmationMode,
    highAmountThreshold: Number(policy.highAmountThreshold),
    lowConfidenceThreshold: policy.lowConfidenceThreshold,
    duplicateCheckEnabled: policy.duplicateCheckEnabled,
    missingMappingBlocksAutoSync: policy.missingMappingBlocksAutoSync,
  };
}

export function getDefaultAutomationPolicy(): WorkspaceAutomationPolicy {
  return { ...DEFAULT_POLICY };
}

export async function getWorkspaceAutomationPolicy(
  workspaceId: string,
): Promise<WorkspaceAutomationPolicy> {
  const policy = await prisma.financeAutomationPolicy.findUnique({
    where: { workspaceId },
  });

  return toPolicySnapshot(policy);
}

function hasMissingLineMappings(
  extraction: FinanceExtractionResult,
  requireStrictMappings: boolean,
) {
  if (!requireStrictMappings) {
    return false;
  }

  return extraction.line_items.some(
    (line) =>
      !line.account_code ||
      !line.tax_code ||
      (!line.item_code && !line.description),
  );
}

export function buildSyncDecisionAssessment(input: {
  policy: WorkspaceAutomationPolicy;
  extraction: FinanceExtractionResult;
  selectedContact: FinanceContact | null;
  duplicateDetected?: boolean;
  workspaceCompanyMatch: "seller" | "buyer" | "unknown";
}) {
  const { policy, extraction, selectedContact, duplicateDetected = false } = input;
  const riskReasons = new Set<string>();

  if (extraction.confidence_score < policy.lowConfidenceThreshold) {
    riskReasons.add(
      `AI confidence ${extraction.confidence_score.toFixed(2)} is below the workspace threshold ${policy.lowConfidenceThreshold.toFixed(2)}.`,
    );
  }

  if (input.workspaceCompanyMatch === "unknown") {
    riskReasons.add("Workspace company could not be matched to seller or buyer.");
  }

  if (!selectedContact) {
    riskReasons.add("Counterparty could not be uniquely matched to a SQL contact.");
  }

  if (
    typeof extraction.total_amount === "number" &&
    extraction.total_amount >= policy.highAmountThreshold
  ) {
    riskReasons.add(
      `Total amount ${extraction.total_amount.toFixed(2)} is above the high-amount threshold ${policy.highAmountThreshold.toFixed(2)}.`,
    );
  }

  if (policy.duplicateCheckEnabled && duplicateDetected) {
    riskReasons.add("A potential duplicate document was detected.");
  }

  if (hasMissingLineMappings(extraction, policy.missingMappingBlocksAutoSync)) {
    riskReasons.add("One or more line items are missing item/account/tax mappings required for auto-sync.");
  }

  for (const riskFlag of extraction.risk_flags) {
    if (riskFlag.trim()) {
      riskReasons.add(riskFlag.trim());
    }
  }

  const riskLevel: FinanceRiskLevel =
    riskReasons.size > 0 ? "HIGH_RISK" : "NORMAL";

  let syncDecision: FinanceSyncDecision;
  if (riskLevel === "NORMAL") {
    syncDecision = policy.normalRequiresAccountantConfirmation
      ? "REQUIRES_ACCOUNTANT_CONFIRMATION"
      : "AUTO_SYNC";
  } else if (!policy.highRiskRequiresConfirmation) {
    syncDecision = "AUTO_SYNC";
  } else if (policy.highRiskConfirmationMode === "ACCOUNTANT_ONLY") {
    syncDecision = "REQUIRES_ACCOUNTANT_CONFIRMATION";
  } else {
    syncDecision = "REQUIRES_ACCOUNTANT_OR_CUSTOMER_CONFIRMATION";
  }

  return {
    riskLevel,
    riskReasons: [...riskReasons],
    syncDecision,
    policySnapshot: policy,
  } satisfies FinanceDecisionAssessment;
}
