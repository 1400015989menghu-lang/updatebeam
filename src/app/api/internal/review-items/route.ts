import { NextResponse } from "next/server";

import { getInternalReviewAccessResult } from "@/lib/internal-review-access";
import { getReviewQueuePageData } from "@/lib/review-queue";

export async function GET(request: Request) {
  const access = await getInternalReviewAccessResult();

  if (access.kind === "unauthenticated") {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  if (access.kind === "forbidden") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const url = new URL(request.url);
  const status = url.searchParams.get("status") || undefined;
  const sourceSlug = url.searchParams.get("sourceSlug") || undefined;
  const targetDate = url.searchParams.get("targetDate") || undefined;
  const payload = await getReviewQueuePageData({
    status,
    sourceSlug,
    targetDate,
  });

  return NextResponse.json(payload);
}
