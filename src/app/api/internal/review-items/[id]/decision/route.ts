import { NextResponse } from "next/server";

import { getInternalReviewAccessResult } from "@/lib/internal-review-access";
import { applyReviewDecision } from "@/lib/review-queue";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const access = await getInternalReviewAccessResult();

  if (access.kind === "unauthenticated") {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  if (access.kind === "forbidden") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await request.json().catch(() => ({}));
  const { id } = await params;

  try {
    const result = await applyReviewDecision({
      ...body,
      reviewItemId: id,
    });

    return NextResponse.json({
      ...result,
      message:
        result.action === "approve_publish"
          ? "Manual update published to internal data."
          : result.action === "start_review"
            ? "Review item moved to reviewing."
            : result.action === "dismiss"
              ? "Review item dismissed."
              : "Review item resolved with no update.",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Review queue action failed.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
