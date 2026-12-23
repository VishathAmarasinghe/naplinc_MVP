import { buildFallbackContentPlan as buildV2Plan } from "../contentStrategist/fallbackContentPlan";
import type { ContentPlan } from "../../../types/contentPlan";

export type BriefInput = {
  topic: string;
  audience?: string;
  tone?: string;
  bullets?: string[];
};

export function buildFallbackContentPlan(brief: BriefInput): ContentPlan {
  return buildV2Plan({
    topic: brief.topic,
    audience: brief.audience,
    tone: brief.tone,
    bullets: brief.bullets,
    canvasPreset: "linkedin_1_1",
  });
}
