import { createAgent, toolCallLimitMiddleware } from "langchain";
import { stepChatModel } from "../../../shared/llm/llm";
import { buildNappyPlanChatSystemPrompt } from "./nappyAgent.prompts";
import { createNappyPlanChatTools } from "./nappyPlanChat.tools";
import type { NappyPlanChatToolContext } from "./nappyPlanChat.toolContext";

export function createNappyPlanChatAgent(ctx: NappyPlanChatToolContext) {
  const tools = createNappyPlanChatTools(ctx);
  const systemPrompt = buildNappyPlanChatSystemPrompt({
    planTopic: ctx.planTopic,
    planGoal: ctx.planGoal,
    planPostCount: ctx.planPostCount,
    workspaceId: ctx.workspaceId,
    planId: ctx.planId,
    currentDateIso: ctx.nowIso(),
  });
  const model = stepChatModel("plan_edit_chat", { tools: true });
  return createAgent({
    model,
    tools,
    systemPrompt,
    middleware: [
      toolCallLimitMiddleware({ threadLimit: 40, runLimit: 40, exitBehavior: "end" }),
    ],
  });
}

export type NappyPlanChatAgent = ReturnType<typeof createNappyPlanChatAgent>;
