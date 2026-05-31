import { NextRequest } from "next/server";

import { errorResponse, jsonResponse } from "@/lib/api-helpers";
import { getInternalReviewAccessResult } from "@/lib/internal-review-access";
import { reviewFeedbackSubmission } from "@/lib/monitoring-service";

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
    const feedback = await reviewFeedbackSubmission(id, body);

    return jsonResponse({
      ok: true,
      id: feedback.id,
      status: feedback.status,
    });
  } catch (error) {
    return errorResponse(
      error instanceof Error ? error.message : "Failed to update feedback item.",
      400,
    );
  }
}
