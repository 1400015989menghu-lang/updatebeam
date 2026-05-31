import { NextRequest } from "next/server";

import { errorResponse, jsonResponse } from "@/lib/api-helpers";
import { getInternalReviewAccessResult } from "@/lib/internal-review-access";
import { runTrackedSourceCrawl } from "@/lib/source-runner";

export const runtime = "nodejs";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  const access = await getInternalReviewAccessResult();

  if (access.kind === "unauthenticated") {
    return errorResponse("Authentication required.", 401);
  }

  if (access.kind === "forbidden") {
    return errorResponse("Forbidden.", 403);
  }

  try {
    const body = await request.json().catch(() => ({}));
    const { slug } = await params;
    const result = await runTrackedSourceCrawl(slug, body);

    return jsonResponse({
      ok: true,
      dryRun: result.dryRun,
      targetDate: result.targetDate,
      stdout: result.stdout,
      stderr: result.stderr,
      summary: result.summary,
      recordedRun: result.recordedRun,
      artifacts: result.artifacts,
    });
  } catch (error) {
    return errorResponse(
      error instanceof Error ? error.message : "Failed to run tracked source crawl.",
      400,
    );
  }
}
