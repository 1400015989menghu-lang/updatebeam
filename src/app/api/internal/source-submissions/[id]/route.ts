import { NextRequest } from "next/server";

import { errorResponse, jsonResponse } from "@/lib/api-helpers";
import { getInternalReviewAccessResult } from "@/lib/internal-review-access";
import { reviewSourceSubmission } from "@/lib/monitoring-service";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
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
    const submission = await reviewSourceSubmission(id, body);

    return jsonResponse({
      ok: true,
      id: submission.id,
      status: submission.status,
    });
  } catch (error) {
    return errorResponse(
      error instanceof Error ? error.message : "Failed to update source request.",
      400,
    );
  }
}
