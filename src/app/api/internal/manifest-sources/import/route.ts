import { errorResponse, jsonResponse } from "@/lib/api-helpers";
import { getInternalReviewAccessResult } from "@/lib/internal-review-access";
import { importMissingTrackedSourcesFromManifest } from "@/lib/monitoring-service";

export async function POST() {
  const access = await getInternalReviewAccessResult();

  if (access.kind === "unauthenticated") {
    return errorResponse("Authentication required.", 401);
  }

  if (access.kind === "forbidden") {
    return errorResponse("Forbidden.", 403);
  }

  try {
    const result = await importMissingTrackedSourcesFromManifest();
    return jsonResponse({
      ok: true,
      createdCount: result.createdCount,
      skippedCount: result.skippedCount,
      createdSlugs: result.createdSlugs,
    }, 201);
  } catch (error) {
    return errorResponse(
      error instanceof Error ? error.message : "Failed to import manifest sources.",
      400,
    );
  }
}
