import { NextRequest } from "next/server";

import { errorResponse, jsonResponse } from "@/lib/api-helpers";
import { getInternalReviewAccessResult } from "@/lib/internal-review-access";
import { createTrackedSourceFromSubmission } from "@/lib/monitoring-service";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const access = await getInternalReviewAccessResult();

  if (access.kind === "unauthenticated") {
    return errorResponse("Authentication required.", 401);
  }

  if (access.kind === "forbidden") {
    return errorResponse("Forbidden.", 403);
  }

  try {
    const body = await request.json();
    const { id } = await params;
    const result = await createTrackedSourceFromSubmission(id, body);

    return jsonResponse({
      ok: true,
      submissionId: result.submission.id,
      trackedSourceId: result.trackedSource.id,
      trackedSourceSlug: result.trackedSource.slug,
    }, 201);
  } catch (error) {
    return errorResponse(
      error instanceof Error ? error.message : "Failed to create tracked source.",
      400,
    );
  }
}
