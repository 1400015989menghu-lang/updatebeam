import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";

import { trackedSourceRunSchema } from "@/lib/monitoring";
import { prisma } from "@/lib/prisma";

const execFileAsync = promisify(execFile);

type SourceArtifactSnapshot = {
  updates: Array<{
    id: string;
    slug: string;
    title: string;
    isPublic: boolean;
    createdAt: string;
  }>;
  reviewItems: Array<{
    id: string;
    summary: string;
    status: string;
    createdAt: string;
  }>;
};

function parseRunSummary(stdout: string) {
  const lines = stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const sourceLine = lines.find((line) => line.includes(": adapter="));
  const processedLine = lines.find((line) => line.startsWith("Processed "));

  const sourceMatch = sourceLine?.match(
    /^([^:]+): adapter=([^\s]+) status=([^\s]+) normalized=(\d+) inserted=(\d+) updated=(\d+) reviews=(\d+) review_inserted=(\d+)$/,
  );
  const processedMatch = processedLine?.match(
    /^Processed (\d+) source\(s\)\. Inserted (\d+), updated (\d+), review items (\d+), review rows inserted (\d+)\.$/,
  );

  return {
    source:
      sourceMatch
        ? {
            slug: sourceMatch[1],
            adapter: sourceMatch[2],
            status: sourceMatch[3],
            normalizedCount: Number(sourceMatch[4]),
            insertedCount: Number(sourceMatch[5]),
            updatedCount: Number(sourceMatch[6]),
            reviewCount: Number(sourceMatch[7]),
            reviewInsertedCount: Number(sourceMatch[8]),
          }
        : null,
    totals:
      processedMatch
        ? {
            processedSources: Number(processedMatch[1]),
            insertedCount: Number(processedMatch[2]),
            updatedCount: Number(processedMatch[3]),
            reviewCount: Number(processedMatch[4]),
            reviewInsertedCount: Number(processedMatch[5]),
          }
        : null,
  };
}

async function loadArtifactSnapshot(sourceId: string, targetDate: string | null): Promise<SourceArtifactSnapshot> {
  const targetDateFilter = targetDate ? new Date(`${targetDate}T00:00:00.000Z`) : null;
  const [updates, reviewItems] = await Promise.all([
    prisma.sourceUpdate.findMany({
      where: {
        sourceId,
        ...(targetDateFilter ? { targetDate: targetDateFilter } : {}),
      },
      orderBy: [{ createdAt: "desc" }, { updatedAt: "desc" }],
      take: 8,
      select: {
        id: true,
        slug: true,
        title: true,
        isPublic: true,
        createdAt: true,
      },
    }),
    prisma.sourceReviewItem.findMany({
      where: {
        sourceId,
        ...(targetDateFilter ? { targetDate: targetDateFilter } : {}),
      },
      orderBy: [{ createdAt: "desc" }],
      take: 8,
      select: {
        id: true,
        summary: true,
        status: true,
        createdAt: true,
      },
    }),
  ]);

  return {
    updates: updates.map((item) => ({
      id: item.id,
      slug: item.slug,
      title: item.title,
      isPublic: item.isPublic,
      createdAt: item.createdAt.toISOString(),
    })),
    reviewItems: reviewItems.map((item) => ({
      id: item.id,
      summary: item.summary,
      status: item.status,
      createdAt: item.createdAt.toISOString(),
    })),
  };
}

export async function runTrackedSourceCrawl(slug: string, input: unknown) {
  const parsed = trackedSourceRunSchema.parse(input);
  const projectRoot = process.cwd();
  const scriptPath = path.join(projectRoot, "scripts", "run_source_crawl.py");
  const trackedSource = await prisma.trackedSource.findUnique({
    where: { slug },
    select: {
      id: true,
    },
  });

  if (!trackedSource) {
    throw new Error("Tracked source not found.");
  }

  const beforeSnapshot = parsed.dryRun
    ? null
    : await loadArtifactSnapshot(trackedSource.id, parsed.targetDate || null);

  const args = [
    scriptPath,
    "--slug",
    slug,
    "--limit",
    "1",
    "--max-list-pages",
    String(parsed.maxListPages),
    "--max-detail-pages",
    String(parsed.maxDetailPages),
    "--timeout-seconds",
    String(parsed.timeoutSeconds),
  ];

  if (parsed.dryRun) {
    args.push("--dry-run");
  }
  if (parsed.targetDate) {
    args.push("--target-date", parsed.targetDate);
  }

  const { stdout, stderr } = await execFileAsync("python3", args, {
    cwd: projectRoot,
    env: {
      ...process.env,
      PATH: `/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:${process.env.PATH || ""}`,
    },
    maxBuffer: 10 * 1024 * 1024,
    timeout: Math.max(15, parsed.timeoutSeconds + 15) * 1000,
  });

  const recordedRun = parsed.dryRun
    ? null
    : await prisma.sourceRun.findFirst({
        where: {
          sourceId: trackedSource.id,
        },
        orderBy: [{ finishedAt: "desc" }, { targetDate: "desc" }],
        select: {
          id: true,
          status: true,
          targetDate: true,
          finishedAt: true,
        },
      });
  const afterSnapshot = parsed.dryRun
    ? null
    : await loadArtifactSnapshot(trackedSource.id, parsed.targetDate || null);
  const previousUpdateIds = new Set(beforeSnapshot?.updates.map((item) => item.id) || []);
  const previousReviewItemIds = new Set(beforeSnapshot?.reviewItems.map((item) => item.id) || []);
  const newUpdates = afterSnapshot?.updates.filter((item) => !previousUpdateIds.has(item.id)) || [];
  const newReviewItems = afterSnapshot?.reviewItems.filter((item) => !previousReviewItemIds.has(item.id)) || [];

  return {
    dryRun: parsed.dryRun,
    targetDate: parsed.targetDate || "",
    stdout: stdout.trim(),
    stderr: stderr.trim(),
    summary: parseRunSummary(stdout.trim()),
    recordedRun: recordedRun
      ? {
          id: recordedRun.id,
          status: recordedRun.status,
          targetDate: recordedRun.targetDate.toISOString().slice(0, 10),
          finishedAt: recordedRun.finishedAt.toISOString(),
        }
      : null,
    artifacts: {
      newUpdates: newUpdates.slice(0, 3),
      latestUpdates: afterSnapshot?.updates.slice(0, 3) || [],
      newReviewItems: newReviewItems.slice(0, 3),
      latestReviewItems: afterSnapshot?.reviewItems.slice(0, 3) || [],
    },
  };
}
