"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import {
  SOURCE_CATEGORY_OPTIONS,
  TRACKED_SOURCE_ADAPTER_OPTIONS,
  TRACKED_SOURCE_AUTOMATION_OPTIONS,
  TRACKED_SOURCE_SOURCE_TYPE_OPTIONS,
} from "@/lib/monitoring";

type TrackedSourceDetailFormProps = {
  source: {
    slug: string;
    name: string;
    organizationName: string;
    description: string;
    rootUrl: string;
    category: string;
    adapterType: string;
    sourceType: string;
    automationMode: string;
    timezone: string;
    cadence: string;
    isActive: boolean;
    isPublic: boolean;
    includeKeywords: string[];
    seedUrls: string[];
  };
};

function linesToList(value: string) {
  return [...new Set(value.split("\n").map((item) => item.trim()).filter(Boolean))];
}

const fieldClass =
  "h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20";
const textareaClass =
  "w-full rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20";
const labelClass =
  "block text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground";

export function TrackedSourceDetailForm({ source }: TrackedSourceDetailFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [name, setName] = useState(source.name);
  const [organizationName, setOrganizationName] = useState(source.organizationName);
  const [description, setDescription] = useState(source.description);
  const [rootUrl, setRootUrl] = useState(source.rootUrl);
  const [category, setCategory] = useState(source.category);
  const [adapterType, setAdapterType] = useState(source.adapterType);
  const [sourceType, setSourceType] = useState(source.sourceType);
  const [automationMode, setAutomationMode] = useState(source.automationMode);
  const [timezone, setTimezone] = useState(source.timezone);
  const [cadence, setCadence] = useState(source.cadence);
  const [isActive, setIsActive] = useState(source.isActive);
  const [isPublic, setIsPublic] = useState(source.isPublic);
  const [seedUrls, setSeedUrls] = useState(source.seedUrls.join("\n"));
  const [includeKeywords, setIncludeKeywords] = useState(source.includeKeywords.join("\n"));
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  function save() {
    setError(null);
    setMessage(null);

    startTransition(async () => {
      const response = await fetch(`/api/internal/tracked-sources/${encodeURIComponent(source.slug)}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name,
          organizationName,
          description,
          rootUrl,
          category,
          adapterType,
          sourceType,
          automationMode,
          timezone,
          cadence,
          isActive,
          isPublic,
          seedUrls: linesToList(seedUrls),
          includeKeywords: linesToList(includeKeywords),
        }),
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(typeof payload.error === "string" ? payload.error : "Failed to update tracked source.");
        return;
      }

      setMessage("Tracked source updated.");
      router.refresh();
    });
  }

  return (
    <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-foreground">Source settings</h2>
          <p className="mt-1 max-w-3xl text-[12.5px] leading-6 text-muted-foreground">
            Update the crawl and publication settings. The slug is fixed so existing links stay
            stable.
          </p>
        </div>
        <div className="rounded-md border border-border bg-muted/40 px-3 py-2.5">
          <div className={labelClass}>Slug</div>
          <div className="mt-0.5 font-medium text-foreground">{source.slug}</div>
        </div>
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <label className="space-y-1.5">
          <span className={labelClass}>Name</span>
          <input value={name} onChange={(event) => setName(event.target.value)} className={fieldClass} />
        </label>
        <label className="space-y-1.5">
          <span className={labelClass}>Organization</span>
          <input
            value={organizationName}
            onChange={(event) => setOrganizationName(event.target.value)}
            className={fieldClass}
          />
        </label>
        <label className="space-y-1.5 lg:col-span-2">
          <span className={labelClass}>Description</span>
          <textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="What this source covers and why it matters."
            rows={3}
            className={textareaClass}
          />
        </label>
        <label className="space-y-1.5 lg:col-span-2">
          <span className={labelClass}>Root URL</span>
          <input value={rootUrl} onChange={(event) => setRootUrl(event.target.value)} className={fieldClass} />
        </label>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <label className="space-y-1.5">
          <span className={labelClass}>Category</span>
          <select value={category} onChange={(event) => setCategory(event.target.value)} className={fieldClass}>
            {SOURCE_CATEGORY_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1.5">
          <span className={labelClass}>Adapter</span>
          <select
            value={adapterType}
            onChange={(event) => setAdapterType(event.target.value)}
            className={fieldClass}
          >
            {TRACKED_SOURCE_ADAPTER_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1.5">
          <span className={labelClass}>Automation</span>
          <select
            value={automationMode}
            onChange={(event) => setAutomationMode(event.target.value)}
            className={fieldClass}
          >
            {TRACKED_SOURCE_AUTOMATION_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1.5">
          <span className={labelClass}>Source type</span>
          <select
            value={sourceType}
            onChange={(event) => setSourceType(event.target.value)}
            className={fieldClass}
          >
            {TRACKED_SOURCE_SOURCE_TYPE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1.5">
          <span className={labelClass}>Timezone</span>
          <input value={timezone} onChange={(event) => setTimezone(event.target.value)} className={fieldClass} />
        </label>
        <label className="space-y-1.5">
          <span className={labelClass}>Cadence</span>
          <input value={cadence} onChange={(event) => setCadence(event.target.value)} className={fieldClass} />
        </label>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <label className="space-y-1.5">
          <span className={labelClass}>Seed URLs</span>
          <textarea
            value={seedUrls}
            onChange={(event) => setSeedUrls(event.target.value)}
            placeholder="One URL per line"
            rows={6}
            className={textareaClass}
          />
        </label>
        <label className="space-y-1.5">
          <span className={labelClass}>Include keywords</span>
          <textarea
            value={includeKeywords}
            onChange={(event) => setIncludeKeywords(event.target.value)}
            placeholder="One keyword per line"
            rows={6}
            className={textareaClass}
          />
        </label>
      </div>

      <div className="mt-4 flex flex-wrap gap-6 rounded-md border border-border bg-muted/40 p-4">
        <label className="flex items-center gap-2.5 text-sm font-medium text-foreground">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(event) => setIsActive(event.target.checked)}
            className="size-4 rounded border border-input"
          />
          Active in monitoring
        </label>
        <label className="flex items-center gap-2.5 text-sm font-medium text-foreground">
          <input
            type="checkbox"
            checked={isPublic}
            onChange={(event) => setIsPublic(event.target.checked)}
            className="size-4 rounded border border-input"
          />
          Visible on public catalog
        </label>
      </div>

      {error ? (
        <p className="mt-4 rounded-md border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="mt-4 rounded-md border border-ok/40 bg-ok-soft px-3 py-2 text-sm text-ok">
          {message}
        </p>
      ) : null}

      <div className="mt-4 flex flex-wrap gap-3">
        <Button type="button" variant="outline" onClick={() => setIsActive(false)} disabled={isPending}>
          Pause source
        </Button>
        <Button type="button" onClick={save} disabled={isPending}>
          {isPending ? "Saving…" : "Save source settings"}
        </Button>
      </div>
    </section>
  );
}
