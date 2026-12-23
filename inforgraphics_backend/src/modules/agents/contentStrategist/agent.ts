import { ChatOpenAI } from "@langchain/openai";
import { createAgent } from "langchain";
import { env } from "../../../config/env";
import { buildChatOpenAIConfig } from "../../../lib/llm";
import { createContentStrategistDeps } from "./deps";
import {
  buildContentStrategistUserMessage,
  loadContentStrategistSystemPrompt,
} from "./prompts/loadSystemPrompt";
import { createContentStrategistTools } from "./tools";
import type { UserBrief } from "./types";
import { createEmptyRunContext } from "./types";

export type CreateContentStrategistAgentParams = {
  brief: UserBrief;
  model?: string;
  temperature?: number;
};

export function createContentStrategistAgent(params: CreateContentStrategistAgentParams) {
  const runContext = createEmptyRunContext(params.brief);
  const deps = createContentStrategistDeps(runContext);
  const tools = createContentStrategistTools(deps);
  const systemPrompt = loadContentStrategistSystemPrompt();

  const model = new ChatOpenAI(
    buildChatOpenAIConfig({
      model: params.model ?? env.LLM_MODEL,
      temperature: params.temperature ?? env.CONTENT_STRATEGIST_TEMPERATURE,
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
    userMessage: buildContentStrategistUserMessage({
      topic: params.brief.topic,
      audience: params.brief.audience,
      tone: params.brief.tone,
      bullets: params.brief.bullets,
      canvasPreset: params.brief.canvasPreset,
    }),
  };
}

export type ContentStrategistAgentBundle = ReturnType<typeof createContentStrategistAgent>;
