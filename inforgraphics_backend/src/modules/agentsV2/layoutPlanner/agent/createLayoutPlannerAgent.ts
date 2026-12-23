import { ChatOpenAI } from "@langchain/openai";
import { createAgent } from "langchain";
import { HumanMessage } from "@langchain/core/messages";
import { env } from "../../../../config/env";
import { buildChatOpenAIConfig } from "../../../../lib/llm";
import { agentsV2RunConfig } from "../../../../shared/observability/langsmithRunConfig";
import type { IntentRoute } from "../../shared/contracts/intentRoute.schema";
import type { SemanticLayoutSpec } from "../../shared/contracts/semanticLayoutSpec.schema";
import {
  createLayoutPlannerAgentDeps,
  type LayoutPlannerToolContext,
} from "./layoutPlannerToolContext";
import { createLayoutPlannerTools } from "../tools";
import {
  buildLayoutPlannerSystemPrompt,
  buildLayoutPlannerUserMessage,
} from "../prompts/loadSystemPrompt";

export function createLayoutPlannerAgent(params: {
  semanticSpec: SemanticLayoutSpec;
  intentRoute: IntentRoute;
  toolContext: LayoutPlannerToolContext;
}) {
  const deps = createLayoutPlannerAgentDeps(params.toolContext);
  const tools = createLayoutPlannerTools(deps);
  const systemPrompt = buildLayoutPlannerSystemPrompt(
    params.semanticSpec,
    params.intentRoute
  );

  const model = new ChatOpenAI(
    buildChatOpenAIConfig({
      model: env.LAYOUT_PLANNER_MODEL ?? env.LLM_MODEL,
      temperature: env.LAYOUT_PLANNER_TEMPERATURE,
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
    userMessage: buildLayoutPlannerUserMessage(),
  };
}

export type LayoutPlannerAgentBundle = ReturnType<typeof createLayoutPlannerAgent>;

export async function invokeLayoutPlannerAgent(
  bundle: LayoutPlannerAgentBundle,
  options?: { signal?: AbortSignal; recursionLimit?: number }
) {
  const { requestId, semanticSpec } = bundle.deps.toolContext;
  const state = await bundle.agent.invoke(
    { messages: [new HumanMessage(bundle.userMessage)] },
    agentsV2RunConfig({
      requestId,
      runName: `agents-v2-layout-planner-${requestId}`,
      agent: "layout-planner",
      topic: semanticSpec.memorySentence.slice(0, 120),
      signal: options?.signal,
      recursionLimit:
        options?.recursionLimit ?? env.LAYOUT_PLANNER_RECURSION_LIMIT,
    })
  );
  return bundle.deps.toolContext.finalizedDraft;
}
