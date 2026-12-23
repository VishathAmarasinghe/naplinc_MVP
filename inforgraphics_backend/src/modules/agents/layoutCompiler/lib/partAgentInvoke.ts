import { HumanMessage } from "@langchain/core/messages";
import type { BaseMessage } from "@langchain/core/messages";
import { createLayoutPartAgent } from "../agent";
import { buildPartTaskMessage } from "./partBrief";
import type { LlmLayoutPart } from "./partPlan";
import type { LayoutCompilerRunContext } from "../types";
import { PART_AGENT_RECURSION_LIMIT } from "../types";

export type PartAgentInvokeOptions = {
  model?: string;
  temperature?: number;
  recursionLimit?: number;
  signal?: AbortSignal;
  retryErrors?: string[];
};

export async function invokeLayoutPartAgent(
  runContext: LayoutCompilerRunContext,
  part: LlmLayoutPart,
  options?: PartAgentInvokeOptions
): Promise<BaseMessage[]> {
  runContext.currentPart = part;
  const bundle = createLayoutPartAgent({
    runContext,
    model: options?.model,
    temperature: options?.temperature,
  });

  const content = buildPartTaskMessage(
    part,
    runContext.handoff,
    runContext,
    options?.retryErrors
  );

  const state = await bundle.agent.invoke(
    { messages: [new HumanMessage(content)] },
    {
      signal: options?.signal,
      recursionLimit: options?.recursionLimit ?? PART_AGENT_RECURSION_LIMIT,
    }
  );

  return (state as { messages?: BaseMessage[] }).messages ?? [];
}
