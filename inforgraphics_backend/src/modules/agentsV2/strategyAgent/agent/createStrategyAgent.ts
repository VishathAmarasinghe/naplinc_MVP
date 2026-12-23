import { ChatOpenAI } from "@langchain/openai";
import { createAgent } from "langchain";
import { env } from "../../../../config/env";
import { buildChatOpenAIConfig } from "../../../../lib/llm";
import type { IntentRoute } from "../../shared/contracts/intentRoute.schema";
import type { UserBrief } from "../../shared/contracts/userBrief.schema";
import {
  createStrategyAgentDeps,
  type StrategyToolContext,
} from "../strategyToolContext";
import { createStrategyAgentTools } from "../tools";
import {
  buildStrategySystemPrompt,
  buildStrategyUserMessage,
} from "../prompts/loadSystemPrompt";

export type CreateStrategyAgentParams = {
  brief: UserBrief;
  intentRoute: IntentRoute;
  toolContext: StrategyToolContext;
  model?: string;
  temperature?: number;
};

export function createStrategyAgent(params: CreateStrategyAgentParams) {
  const deps = createStrategyAgentDeps(params.toolContext);
  const tools = createStrategyAgentTools(deps);
  const systemPrompt = buildStrategySystemPrompt(params.intentRoute);

  const model = new ChatOpenAI(
    buildChatOpenAIConfig({
      model: params.model ?? env.LLM_MODEL,
      temperature: params.temperature ?? env.STRATEGY_AGENT_TEMPERATURE,
      modelKwargs: { parallel_tool_calls: false },
    })
  );

  const agent = createAgent({
    model,
    tools,
    systemPrompt,
  });

  return {
    agent,
    deps,
    userMessage: buildStrategyUserMessage(params.brief),
  };
}

export type StrategyAgentBundle = ReturnType<typeof createStrategyAgent>;
