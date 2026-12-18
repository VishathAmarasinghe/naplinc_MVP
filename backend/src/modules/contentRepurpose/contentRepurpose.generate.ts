import { GOALS } from "../postGeneration/postGeneration.constants";

/** Repurpose UI transformation intents (value or label). */
const TRANSFORMATION_INTENT_TO_GOAL: Record<string, string> = {
  thought_leadership: "authority",
  educational: "authority",
  storytelling: "engagement",
  personal_insight: "community",
  professional_summary: "authority",
  contrarian: "engagement",
  "thought leadership": "authority",
  "personal insight": "community",
  "professional summary": "authority",
  "contrarian opinion": "engagement",
};

/**
 * Maps content-repurpose transformation intent to a valid post-generation goal slug.
 * Returns null when intent is empty or cannot be mapped (goal is optional).
 */
export function mapRepurposeIntentToPostGoal(intent: string | undefined | null): string | null {
  const raw = intent?.trim();
  if (!raw) return null;

  const normalized = raw.toLowerCase().replace(/\s+/g, "_");
  const bySlug = TRANSFORMATION_INTENT_TO_GOAL[normalized];
  if (bySlug && GOALS.has(bySlug)) return bySlug;

  const byLabel = TRANSFORMATION_INTENT_TO_GOAL[raw.toLowerCase()];
  if (byLabel && GOALS.has(byLabel)) return byLabel;

  if (GOALS.has(normalized)) return normalized;

  return null;
}
