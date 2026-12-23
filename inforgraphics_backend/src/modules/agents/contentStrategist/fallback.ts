import { buildFallbackContentPlan } from "./fallbackContentPlan";
import { contentPlanToStrategistHandoff } from "./lib/contentPlanToHandoff";
import type { ContentPlan, UserBrief, StrategistHandoff } from "./types";

/**
 * Deterministic ContentPlan when OPENAI_API_KEY is missing or the agent fails.
 */
export function buildFallbackContentPlanForBrief(brief: UserBrief): ContentPlan {
  return buildFallbackContentPlan(brief);
}

export function buildFallbackStrategistHandoff(brief: UserBrief): StrategistHandoff {
  return contentPlanToStrategistHandoff(buildFallbackContentPlan(brief));
}
