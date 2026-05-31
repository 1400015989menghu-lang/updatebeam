import { NextRequest } from "next/server";

import { errorResponse, jsonResponse } from "@/lib/api-helpers";
import { getInternalReviewAccessResult } from "@/lib/internal-review-access";
import { updateTrackedSource } from "@/lib/monitoring-service";

export async function PATCH(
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
    const body = await request.json();
    const { slug } = await params;
    const trackedSource = await updateTrackedSource(slug, body);

    return jsonResponse({
      ok: true,
      trackedSourceId: trackedSource.id,
      trackedSourceSlug: trackedSource.slug,
    });
  } catch (error) {
    return errorResponse(
      error instanceof Error ? error.message : "Failed to update tracked source.",
      400,
    );
  }
}
