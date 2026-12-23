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
import { extractContentPlanFromMessages } from "./extractContentPlan";
import { buildFallbackContentPlanForBrief } from "./fallback";
import { contentPlanToStrategistHandoff } from "./lib/contentPlanToHandoff";
import { strategistHandoffSchema } from "./schemas/strategistHandoff.schema";
import { userBriefSchema } from "./schemas/strategistHandoff.schema";
import type { ContentPlan, StrategistHandoff, UserBrief } from "./types";

export { CONTENT_STRATEGIST_DEFAULT_TASK };

export type RunContentStrategistOptions = {
  model?: string;
  temperature?: number;
  recursionLimit?: number;
  signal?: AbortSignal;
  task?: string;
};

export type RunContentStrategistResult = {
  contentPlan: ContentPlan;
  handoff: StrategistHandoff;
  chatSummary: string;
  warning?: string;
  usedFallback: boolean;
  messages: BaseMessage[];
};

function packResult(
  contentPlan: ContentPlan,
  usedFallback: boolean,
  messages: BaseMessage[],
  warning?: string
): RunContentStrategistResult {
  const handoff = strategistHandoffSchema.parse(
    contentPlanToStrategistHandoff(contentPlan)
  );
  return {
    contentPlan,
    handoff,
    chatSummary: contentPlan.chatSummary,
    warning,
    usedFallback,
    messages,
  };
}

export async function invokeContentStrategistAgent(
  bundle: ContentStrategistAgentBundle,
  options?: RunContentStrategistOptions
): Promise<{
  contentPlan: ContentPlan | null;
  handoff: StrategistHandoff | null;
  messages: BaseMessage[];
}> {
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
  const contentPlan =
    bundle.deps.runContext.finalizedContentPlan ??
    extractContentPlanFromMessages(messages);
  const handoff =
    bundle.deps.runContext.finalizedHandoff ??
    (contentPlan
      ? strategistHandoffSchema.parse(contentPlanToStrategistHandoff(contentPlan))
      : null);

  return { contentPlan, handoff, messages };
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
    const contentPlan = buildFallbackContentPlanForBrief(brief);
    return packResult(
      contentPlan,
      true,
      [],
      "OPENAI_API_KEY not configured; used fallback content plan."
    );
  }

  let bundle: ReturnType<typeof createContentStrategistAgent> | undefined;

  try {
    bundle = createContentStrategistAgent({
      brief,
      model: options?.model,
      temperature: options?.temperature,
    });

    const { contentPlan, messages } = await invokeContentStrategistAgent(
      bundle,
      options
    );

    if (contentPlan) {
      return packResult(contentPlan, false, messages);
    }

    const fallback = buildFallbackContentPlanForBrief(brief);
    return packResult(
      fallback,
      true,
      messages,
      "Agent did not finalize a valid content plan; used fallback template."
    );
  } catch (err) {
    const fromContext = bundle?.deps.runContext.finalizedContentPlan;
    if (fromContext) {
      return packResult(fromContext, false, []);
    }

    const message =
      err instanceof Error ? err.message : "Content strategist failed";
    const fallback = buildFallbackContentPlanForBrief(brief);
    return packResult(
      fallback,
      true,
      [],
      `LLM error; used fallback: ${message}`
    );
  }
}
