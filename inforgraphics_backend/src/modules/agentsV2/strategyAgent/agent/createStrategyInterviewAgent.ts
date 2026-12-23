import { ChatOpenAI } from "@langchain/openai";
import { createAgent } from "langchain";
import { env } from "../../../../config/env";
import { buildChatOpenAIConfig } from "../../../../lib/llm";
import type { IntentRoute } from "../../shared/contracts/intentRoute.schema";
import type { UserBrief } from "../../shared/contracts/userBrief.schema";
import type { DesignBlueprint } from "../../shared/contracts/designBlueprint.schema";
import type { GatheredContext } from "../session/strategySession.types";
import {
  createStrategyAgentDeps,
  type StrategyToolContext,
} from "../strategyToolContext";
import { createStrategyInterviewTools } from "../tools/interviewTools";
import { buildStrategyInterviewSystemPrompt } from "../prompts/loadSystemPrompt";

export type CreateStrategyInterviewAgentParams = {
  sessionId: string;
  brief: UserBrief;
  intentRoute: IntentRoute;
  toolContext: StrategyToolContext;
  draftBlueprint?: DesignBlueprint | null;
  gatheredContext?: GatheredContext;
  model?: string;
  temperature?: number;
  userTurnCount?: number;
  hasWireframe?: boolean;
};

export function createStrategyInterviewAgent(
  params: CreateStrategyInterviewAgentParams
) {
  const deps = createStrategyAgentDeps(params.toolContext);
  const tools = createStrategyInterviewTools(deps);
  const systemPrompt = buildStrategyInterviewSystemPrompt(params.intentRoute, {
    gatheredContext: params.gatheredContext,
    brief: params.brief,
    agreementSections: params.toolContext.agreementSections,
    userTurnCount: params.userTurnCount,
    hasWireframe: params.hasWireframe,
  });

  const model = new ChatOpenAI(
    buildChatOpenAIConfig({
      model: params.model ?? env.LLM_MODEL,
      temperature: params.temperature ?? env.STRATEGY_INTERVIEW_TEMPERATURE,
      reasoning: "none",
      modelKwargs: { parallel_tool_calls: false },
    })
  );

  const agent = createAgent({
    model,
    tools,
    systemPrompt,
  });

  return { agent, deps };
}

export type StrategyInterviewAgentBundle = ReturnType<
  typeof createStrategyInterviewAgent
>;
