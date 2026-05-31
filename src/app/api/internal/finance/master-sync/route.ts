import { jsonResponse, errorResponse } from "@/lib/api-helpers";
import { prisma } from "@/lib/prisma";
import { runWorkspaceMasterSync } from "@/lib/finance/master-sync";

export const runtime = "nodejs";

function isAuthorized(request: Request) {
  const configured =
    process.env.FINANCE_MASTER_SYNC_TOKEN || process.env.INTERNAL_AUTOMATION_TOKEN || "";
  if (!configured) {
    return false;
  }

  const bearer = request.headers.get("authorization") || "";
  const headerToken = request.headers.get("x-finance-sync-token") || "";
  const token = bearer.startsWith("Bearer ") ? bearer.slice(7) : headerToken;

  return token === configured;
}

export async function POST(request: Request) {
  if (!isAuthorized(request)) {
    return errorResponse("Forbidden.", 403);
  }

  const connections = await prisma.financeSqlConnection.findMany({
    where: { syncEnabled: true },
    select: { workspaceId: true },
  });

  const results = [];

  for (const connection of connections) {
    try {
      const run = await runWorkspaceMasterSync({
        workspaceId: connection.workspaceId,
        triggerType: "SCHEDULED",
      });
      results.push({
        workspaceId: connection.workspaceId,
        status: run.status,
      });
    } catch (error) {
      results.push({
        workspaceId: connection.workspaceId,
        status: "FAILED",
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }

  return jsonResponse({
    ok: true,
    processed: results.length,
    results,
  });
}
