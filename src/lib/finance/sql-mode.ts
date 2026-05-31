export const DEMO_SQL_ACCESS_KEY_PREFIX = "demo-access-key";

export type FinanceSqlMode = "demo" | "real" | "unconfigured";

export function detectFinanceSqlModeFromAccessKey(
  accessKey: string | null | undefined,
): FinanceSqlMode {
  if (!accessKey) {
    return "unconfigured";
  }

  return accessKey.startsWith(DEMO_SQL_ACCESS_KEY_PREFIX) ? "demo" : "real";
}

export function financeSqlModeLabel(mode: FinanceSqlMode) {
  switch (mode) {
    case "demo":
      return "Demo SQL mode";
    case "real":
      return "Real SQL mode";
    default:
      return "Not configured";
  }
}
