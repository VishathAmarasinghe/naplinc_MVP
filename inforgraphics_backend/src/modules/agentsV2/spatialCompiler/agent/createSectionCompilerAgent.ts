import { ChatOpenAI } from "@langchain/openai";
import { createAgent } from "langchain";
import { HumanMessage } from "@langchain/core/messages";
import { env } from "../../../../config/env";
import { buildChatOpenAIConfig } from "../../../../lib/llm";
import { agentsV2RunConfig } from "../../../../shared/observability/langsmithRunConfig";
import type { SectionCompilePayload } from "../input/planSectionCompileJobs";
import {
  createSectionCompilerAgentDeps,
  createSectionCompilerToolContext,
  type SectionCompilerStreamEmit,
} from "./sectionCompilerToolContext";
import { createSectionCompilerTools } from "../tools";
import {
  buildSectionCompilerSystemPrompt,
  buildSectionCompilerUserMessage,
} from "../prompts/loadSystemPrompt";

export function createSectionCompilerAgent(params: {
  payload: SectionCompilePayload;
  emit?: SectionCompilerStreamEmit;
  requestId?: string;
}) {
  const toolContext = createSectionCompilerToolContext(params.payload, params.emit);
  const deps = createSectionCompilerAgentDeps(toolContext);
  const tools = createSectionCompilerTools(deps);
  const systemPrompt = buildSectionCompilerSystemPrompt(params.payload);

  const model = new ChatOpenAI(
    buildChatOpenAIConfig({
      model: env.SECTION_COMPILER_MODEL ?? env.LLM_MODEL,
      temperature: env.SECTION_COMPILER_TEMPERATURE,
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
    userMessage: buildSectionCompilerUserMessage(),
    traceRequestId: params.requestId,
  };
}

export type SectionCompilerAgentBundle = ReturnType<typeof createSectionCompilerAgent>;

export async function invokeSectionCompilerAgent(
  bundle: SectionCompilerAgentBundle,
  options?: { signal?: AbortSignal; recursionLimit?: number }
) {
  const { payload } = bundle.deps.toolContext;
  const requestId =
    bundle.traceRequestId ?? `${payload.partId}:${payload.sectionId}`;
  await bundle.agent.invoke(
    { messages: [new HumanMessage(bundle.userMessage)] },
    agentsV2RunConfig({
      requestId,
      runName: `agents-v2-section-${payload.sectionId}`,
      agent: "section-compiler",
      sectionId: payload.sectionId,
      signal: options?.signal,
      recursionLimit:
        options?.recursionLimit ?? env.SECTION_COMPILER_RECURSION_LIMIT,
    })
  );
  return bundle.deps.toolContext;
}
