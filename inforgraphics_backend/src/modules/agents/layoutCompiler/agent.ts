import { ChatOpenAI } from "@langchain/openai";
import { createAgent } from "langchain";
import { env } from "../../../config/env";
import { buildChatOpenAIConfig } from "../../../lib/llm";
import { createLayoutCompilerDeps } from "./deps";
import { loadLayoutCompilerPartSystemPrompt } from "./prompts/loadSystemPrompt";
import { createLayoutPartAgentTools } from "./tools";
import type { LayoutCompilerRunContext } from "./types";

export type CreateLayoutPartAgentParams = {
  runContext: LayoutCompilerRunContext;
  model?: string;
  temperature?: number;
};

export function createLayoutPartAgent(params: CreateLayoutPartAgentParams) {
  if (!params.runContext.currentPart) {
    throw new Error("createLayoutPartAgent requires runContext.currentPart");
  }
  const deps = createLayoutCompilerDeps(params.runContext);
  const tools = createLayoutPartAgentTools(deps);
  const systemPrompt = loadLayoutCompilerPartSystemPrompt();

  const model = new ChatOpenAI(
    buildChatOpenAIConfig({
      model: params.model ?? env.LLM_MODEL,
      temperature: params.temperature ?? env.LAYOUT_COMPILER_TEMPERATURE,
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

export type LayoutPartAgentBundle = ReturnType<typeof createLayoutPartAgent>;
