import { ChatOpenAI } from "@langchain/openai";
import { createAgent } from "langchain";
import { env } from "../../../config/env";
import { buildChatOpenAIConfig } from "../../../lib/llm";
import type { ContentPlan } from "../contentStrategist/schemas/contentPlan.schema";
import { createBodyComposerDeps } from "./deps";
import {
  buildBodyComposerUserMessage,
  loadBodyComposerSystemPrompt,
} from "./prompts/loadSystemPrompt";
import { createBodyComposerTools } from "./tools";
import { createBodyComposerRunContext } from "./types";

export function createBodyComposerAgent(contentPlan: ContentPlan) {
  const runContext = createBodyComposerRunContext(contentPlan);
  const deps = createBodyComposerDeps(runContext);
  const tools = createBodyComposerTools(deps);

  const model = new ChatOpenAI(
    buildChatOpenAIConfig({
      model: env.LLM_MODEL,
      temperature: env.BODY_COMPOSER_TEMPERATURE,
      modelKwargs: { parallel_tool_calls: false },
    })
  );

  const agent = createAgent({
    model,
    tools,
    systemPrompt: loadBodyComposerSystemPrompt(),
  });

  return {
    agent,
    deps,
    userMessage: buildBodyComposerUserMessage(contentPlan),
  };
}
