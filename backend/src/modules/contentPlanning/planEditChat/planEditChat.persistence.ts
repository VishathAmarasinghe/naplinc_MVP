import { Prisma } from "@prisma/client";
import prisma from "../../../shared/database/prisma";

export async function appendPlanEditChatAssistantMessage(params: {
  sessionId: string;
  runId: string;
  sequence: number;
  body: string;
  payload?: Record<string, unknown>;
}): Promise<void> {
  await prisma.contentPlanChatMessage.create({
    data: {
      sessionId: params.sessionId,
      runId: params.runId,
      role: "ASSISTANT",
      sequence: params.sequence,
      body: params.body,
      ...(params.payload ? { payload: params.payload as Prisma.InputJsonValue } : {}),
    },
  });
}

/**
 * Authoritative plan writes from chat are **HTTP-only** (`confirmRun` / `declineRun`).
 * `persist_plan_update`, `decline_draft`, and `append_assistant_message` exist as host modules,
 * not `bindTools` targets — see architecture doc Section E.
 */
export const NAPPY_PLAN_CHAT_PERSISTENCE_HTTP_ONLY = true as const;
