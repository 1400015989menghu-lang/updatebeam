import { revalidatePath } from "next/cache";
import { z } from "zod";

import { errorResponse, jsonResponse } from "@/lib/api-helpers";
import { answerFinanceQuery } from "@/lib/finance/ai-query";
import { prisma } from "@/lib/prisma";
import { getWorkspaceAccessContext } from "@/lib/workspaces";

export const runtime = "nodejs";

const payloadSchema = z.object({
  query: z.string().trim().min(1).max(1000),
  sessionId: z.string().trim().min(1).optional(),
});

function buildSessionTitle(query: string) {
  return query.trim().slice(0, 60);
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ workspaceSlug: string }> },
) {
  const { workspaceSlug } = await params;
  const access = await getWorkspaceAccessContext(workspaceSlug);

  if (!access) {
    return errorResponse("Authentication required.", 401);
  }

  const parsed = payloadSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return errorResponse("Invalid finance AI request payload.", 400);
  }

  const existingSession = parsed.data.sessionId
    ? await prisma.financeAiChatSession.findFirst({
        where: {
          id: parsed.data.sessionId,
          workspaceId: access.workspaceId,
        },
      })
    : null;

  if (parsed.data.sessionId && !existingSession) {
    return errorResponse("Finance AI session not found in this workspace.", 404);
  }

  const session =
    existingSession ||
    (await prisma.financeAiChatSession.create({
      data: {
        workspaceId: access.workspaceId,
        createdByUserId: access.userId,
        title: buildSessionTitle(parsed.data.query),
      },
    }));

  const answer = await answerFinanceQuery({
    workspaceId: access.workspaceId,
    workspaceSlug,
    query: parsed.data.query,
  });

  const [userMessage, assistantMessage] = await prisma.$transaction(async (tx) => {
    await tx.financeAiChatSession.update({
      where: { id: session.id },
      data: {
        title: session.title || buildSessionTitle(parsed.data.query),
      },
    });

    const nextUserMessage = await tx.financeAiChatMessage.create({
      data: {
        sessionId: session.id,
        role: "USER",
        content: parsed.data.query,
      },
    });

    const nextAssistantMessage = await tx.financeAiChatMessage.create({
      data: {
        sessionId: session.id,
        role: "ASSISTANT",
        content: answer.answer,
        citationsJson: JSON.stringify({
          title: answer.title,
          citations: answer.citations,
        }),
      },
    });

    return [nextUserMessage, nextAssistantMessage];
  });

  revalidatePath(`/app/workspaces/${workspaceSlug}/finance/ai`);

  return jsonResponse({
    ok: true,
    session: {
      id: session.id,
      title: session.title || buildSessionTitle(parsed.data.query),
    },
    userMessage: {
      id: userMessage.id,
      role: userMessage.role,
      content: userMessage.content,
      createdAt: userMessage.createdAt,
    },
    assistantMessage: {
      id: assistantMessage.id,
      role: assistantMessage.role,
      title: answer.title,
      content: assistantMessage.content,
      citations: answer.citations,
      createdAt: assistantMessage.createdAt,
    },
  });
}
