import { HumanMessage } from "@langchain/core/messages";
import type { BaseMessage } from "@langchain/core/messages";
import { env } from "../../../config/env";
import { hasLlm } from "../../../lib/llm";
import {
  createContentStrategistAgent,
  type ContentStrategistAgentBundle,
} from "./agent";
import {
  CONTENT_STRATEGIST_DEFAULT_TASK,
  buildContentStrategistHumanContent,
} from "./contentStrategist.constants";
import { extractHandoffFromMessages } from "./extractHandoff";
import { buildFallbackStrategistHandoff } from "./fallback";
import { userBriefSchema } from "./schemas/strategistHandoff.schema";
import type { StrategistHandoff, UserBrief } from "./types";

export { CONTENT_STRATEGIST_DEFAULT_TASK };

export type RunContentStrategistOptions = {
  model?: string;
  temperature?: number;
  recursionLimit?: number;
  signal?: AbortSignal;
  task?: string;
};

export type RunContentStrategistResult = {
  handoff: StrategistHandoff;
  chatSummary: string;
  warning?: string;
  usedFallback: boolean;
  messages: BaseMessage[];
};

export async function invokeContentStrategistAgent(
  bundle: ContentStrategistAgentBundle,
  options?: RunContentStrategistOptions
): Promise<{ handoff: StrategistHandoff | null; messages: BaseMessage[] }> {
  const state = await bundle.agent.invoke(
    {
      messages: [
        new HumanMessage(
          buildContentStrategistHumanContent(
            options?.task ?? CONTENT_STRATEGIST_DEFAULT_TASK,
            bundle.userMessage
          )
        ),
      ],
    },
    {
      signal: options?.signal,
      recursionLimit:
        options?.recursionLimit ?? env.CONTENT_STRATEGIST_RECURSION_LIMIT,
    }
  );

  const messages = (state as { messages?: BaseMessage[] }).messages ?? [];
  const fromContext = bundle.deps.runContext.finalizedHandoff;
  const fromMessages = extractHandoffFromMessages(messages);
  const handoff = fromContext ?? fromMessages;

  return { handoff, messages };
}

/**
 * Runs Agent 1 end-to-end: ReAct agent with tools, or deterministic fallback.
 */
export async function runContentStrategist(
  input: UserBrief,
  options?: RunContentStrategistOptions
): Promise<RunContentStrategistResult> {
  const brief = userBriefSchema.parse(input);

  if (!hasLlm()) {
    const handoff = buildFallbackStrategistHandoff(brief);
    return {
      handoff,
      chatSummary: handoff.chatSummary,
      warning: "OPENAI_API_KEY not configured; used fallback handoff.",
      usedFallback: true,
      messages: [],
    };
  }

  let bundle: ReturnType<typeof createContentStrategistAgent> | undefined;

  try {
    bundle = createContentStrategistAgent({
      brief,
      model: options?.model,
      temperature: options?.temperature,
    });

    const { handoff, messages } = await invokeContentStrategistAgent(bundle, options);

    if (handoff) {
      return {
        handoff,
        chatSummary: handoff.chatSummary,
        usedFallback: false,
        messages,
      };
    }

    const fallback = buildFallbackStrategistHandoff(brief);
    return {
      handoff: fallback,
      chatSummary: fallback.chatSummary,
      warning:
        "Agent did not finalize a valid handoff; used fallback template.",
      usedFallback: true,
      messages,
    };
  } catch (err) {
    const fromContext = bundle?.deps.runContext.finalizedHandoff;
    if (fromContext) {
      return {
        handoff: fromContext,
        chatSummary: fromContext.chatSummary,
        usedFallback: false,
        messages: [],
      };
    }

    const message = err instanceof Error ? err.message : "Content strategist failed";
    const fallback = buildFallbackStrategistHandoff(brief);
    return {
      handoff: fallback,
      chatSummary: fallback.chatSummary,
      warning: `LLM error; used fallback: ${message}`,
      usedFallback: true,
      messages: [],
    };
  }
}
