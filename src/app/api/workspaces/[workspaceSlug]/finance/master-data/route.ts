import { errorResponse, jsonResponse } from "@/lib/api-helpers";
import { prisma } from "@/lib/prisma";
import { getWorkspaceAccessContext } from "@/lib/workspaces";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ workspaceSlug: string }> },
) {
  const { workspaceSlug } = await params;
  const access = await getWorkspaceAccessContext(workspaceSlug);

  if (!access) {
    return errorResponse("Authentication required.", 401);
  }

  const { searchParams } = new URL(request.url);
  const source = searchParams.get("source") || "customer";

  if (source === "customer" || source === "supplier" || source === "all") {
    const contacts = await prisma.financeContact.findMany({
      where: {
        workspaceId: access.workspaceId,
        active: true,
        ...(source === "customer"
          ? { contactType: "CUSTOMER" }
          : source === "supplier"
            ? { contactType: "SUPPLIER" }
            : {}),
      },
      orderBy: { updatedAt: "desc" },
      take: 50,
    });

    return jsonResponse({ source, items: contacts });
  }

  if (source === "stockitem") {
    const items = await prisma.financeStockItem.findMany({
      where: { workspaceId: access.workspaceId, active: true },
      orderBy: { updatedAt: "desc" },
      take: 50,
    });
    return jsonResponse({ source, items });
  }

  if (source === "tax") {
    const items = await prisma.financeTaxCode.findMany({
      where: { workspaceId: access.workspaceId, active: true },
      orderBy: { updatedAt: "desc" },
      take: 50,
    });
    return jsonResponse({ source, items });
  }

  if (source === "terms") {
    const items = await prisma.financeTerm.findMany({
      where: { workspaceId: access.workspaceId, active: true },
      orderBy: { updatedAt: "desc" },
      take: 50,
    });
    return jsonResponse({ source, items });
  }

  return errorResponse("Unsupported master-data source.", 400);
}
