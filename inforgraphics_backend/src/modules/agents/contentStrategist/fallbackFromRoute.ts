import { buildFallbackContentPlan } from "./fallbackContentPlan";
import { contentPlanToStrategistHandoff } from "./lib/contentPlanToHandoff";
import type { UserBrief } from "./types";

/** Legacy handoff fallback — delegates to ContentPlan v2 builder. */
export function buildFallbackHandoffPayload(brief: UserBrief) {
  const plan = buildFallbackContentPlan(brief);
  return contentPlanToStrategistHandoff(plan);
}
