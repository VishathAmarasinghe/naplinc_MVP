import { ChatOpenAI } from "@langchain/openai";
import { createAgent, toolCallLimitMiddleware } from "langchain";
import { config } from "../../../shared/config";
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
  const model = new ChatOpenAI({
    model: config.llm.largeModel,
    temperature: 0.25,
    apiKey: config.openai.apiKey,
    modelKwargs: { parallel_tool_calls: false },
  });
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
