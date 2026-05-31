"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { cn } from "@/lib/utils";

type AcceptanceCheck = {
  step: string;
  expected: string;
  evidence?: {
    status: "detected" | "missing" | "config";
    summary: string;
    detail: string;
    autoCheck?: boolean;
  };
};

type AcceptanceScenario = {
  title: string;
  subtitle: string;
  href: string;
  checks: readonly AcceptanceCheck[];
};

type Props = {
  workspaceSlug: string;
  financeBase: string;
  scenarios: readonly AcceptanceScenario[];
};

function buildStorageKey(workspaceSlug: string, href: string) {
  return `finance-acceptance:${workspaceSlug}:${href}`;
}

export function ScenarioAcceptanceChecklists({
  workspaceSlug,
  financeBase,
  scenarios,
}: Props) {
  const [checkedMap, setCheckedMap] = useState<Record<string, Record<string, boolean>>>(
    {},
  );
  const [isHydrated, setIsHydrated] = useState(false);

  useEffect(() => {
    const nextState: Record<string, Record<string, boolean>> = {};

    for (const scenario of scenarios) {
      const raw = window.localStorage.getItem(
        buildStorageKey(workspaceSlug, scenario.href),
      );

      if (!raw) {
        nextState[scenario.href] = {};
        continue;
      }

      try {
        const parsed = JSON.parse(raw) as Record<string, boolean>;
        nextState[scenario.href] = parsed && typeof parsed === "object" ? parsed : {};
      } catch {
        nextState[scenario.href] = {};
      }
    }

    setCheckedMap(nextState);
    setIsHydrated(true);
  }, [scenarios, workspaceSlug]);

  function toggleCheck(scenarioHref: string, step: string, checked: boolean) {
    setCheckedMap((current) => {
      const nextScenarioState = {
        ...(current[scenarioHref] || {}),
        [step]: checked,
      };

      const nextState = {
        ...current,
        [scenarioHref]: nextScenarioState,
      };

      window.localStorage.setItem(
        buildStorageKey(workspaceSlug, scenarioHref),
        JSON.stringify(nextScenarioState),
      );

      return nextState;
    });
  }

  function resetScenario(scenarioHref: string) {
    setCheckedMap((current) => {
      const nextState = {
        ...current,
        [scenarioHref]: {},
      };

      window.localStorage.removeItem(buildStorageKey(workspaceSlug, scenarioHref));
      return nextState;
    });
  }

  function markDetectedChecks(scenario: AcceptanceScenario) {
    setCheckedMap((current) => {
      const nextScenarioState = {
        ...(current[scenario.href] || {}),
      };

      for (const check of scenario.checks) {
        if (check.evidence?.autoCheck) {
          nextScenarioState[check.step] = true;
        }
      }

      const nextState = {
        ...current,
        [scenario.href]: nextScenarioState,
      };

      window.localStorage.setItem(
        buildStorageKey(workspaceSlug, scenario.href),
        JSON.stringify(nextScenarioState),
      );

      return nextState;
    });
  }

  const progressMap = useMemo(() => {
    const map: Record<string, { checked: number; total: number }> = {};

    for (const scenario of scenarios) {
      const state = checkedMap[scenario.href] || {};
      const checked = scenario.checks.filter((check) => state[check.step]).length;
      map[scenario.href] = {
        checked,
        total: scenario.checks.length,
      };
    }

    return map;
  }, [checkedMap, scenarios]);

  return (
    <div className="mt-5 grid gap-4 xl:grid-cols-3">
      {scenarios.map((scenario) => {
        const progress = progressMap[scenario.href] || {
          checked: 0,
          total: scenario.checks.length,
        };
        const progressPercent =
          progress.total > 0 ? Math.round((progress.checked / progress.total) * 100) : 0;

        return (
          <article
            key={scenario.title}
            className="rounded-lg border border-border bg-muted/40 p-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[13px] font-semibold text-foreground">
                  {scenario.title}
                </div>
                <div className="mt-0.5 text-[12.5px] text-muted-foreground">
                  {scenario.subtitle}
                </div>
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => markDetectedChecks(scenario)}
                  className="rounded-md border border-input bg-card px-2.5 py-1 text-[12px] font-medium text-foreground transition hover:bg-muted"
                >
                  Check detected
                </button>
                <button
                  type="button"
                  onClick={() => resetScenario(scenario.href)}
                  className="rounded-md border border-input bg-card px-2.5 py-1 text-[12px] font-medium text-muted-foreground transition hover:bg-muted"
                >
                  Clear
                </button>
              </div>
            </div>

            <div className="mt-3 rounded-md border border-border bg-card px-3 py-3">
              <div className="flex items-center justify-between gap-3">
                <div className="text-[12px] font-semibold uppercase tracking-[0.04em] text-muted-foreground">
                  Acceptance progress
                </div>
                <div className="text-[13px] font-semibold tabular-nums text-foreground">
                  {progress.checked}/{progress.total}
                </div>
              </div>
              <div className="mt-2.5 h-2 rounded-full bg-muted">
                <div
                  className="h-2 rounded-full bg-primary transition-all"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
              <div className="mt-2 text-[12px] tabular-nums text-muted-foreground">
                {isHydrated ? `${progressPercent}% complete` : "Loading saved progress…"}
              </div>
            </div>

            <div className="mt-3 space-y-2.5">
              {scenario.checks.map((check) => {
                const checked = Boolean(checkedMap[scenario.href]?.[check.step]);

                return (
                  <label
                    key={check.step}
                    className={cn(
                      "block rounded-md border px-3 py-3 transition",
                      checked
                        ? "border-accent-border bg-accent-soft"
                        : "border-border bg-card",
                    )}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(event) =>
                          toggleCheck(scenario.href, check.step, event.target.checked)
                        }
                        className="mt-1 size-4 rounded border border-input accent-primary"
                      />
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold text-foreground">
                          {check.step}
                        </div>
                        <div className="mt-1.5 text-sm leading-6 text-muted-foreground">
                          {check.expected}
                        </div>
                        {check.evidence ? (
                          <div
                            className={cn(
                              "mt-2.5 rounded-md border px-3 py-2 text-xs leading-5",
                              check.evidence.status === "detected"
                                ? "border-ok/40 bg-ok-soft text-ok"
                                : check.evidence.status === "config"
                                  ? "border-info/40 bg-info-soft text-info"
                                  : "border-warn/40 bg-warn-soft text-warn",
                            )}
                          >
                            <div className="font-semibold">
                              {check.evidence.summary}
                            </div>
                            <div className="mt-1">{check.evidence.detail}</div>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>

            <Link
              href={`${financeBase}/${scenario.href}`}
              className="mt-3 inline-flex items-center rounded-md border border-input bg-card px-3 py-2 text-[13px] font-medium text-foreground transition hover:bg-muted"
            >
              Open this scenario playbook
            </Link>
          </article>
        );
      })}
    </div>
  );
}
