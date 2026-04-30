import type { PlanItemDraft } from "./contentPlanning.agents";

export type ContentPlanQualityScorecard = {
  compositeScore: number;
  dimensions: {
    relevance: number;
    diversity: number;
    grounding: number;
    practicality: number;
    formatFit: number;
    consistency: number;
  };
  hardFails: {
    missingCitationThresholdBreached: boolean;
    duplicateTitleThresholdBreached: boolean;
  };
  notes: string[];
};

export function evaluatePlanQuality(params: {
  items: PlanItemDraft[];
  topic: string;
  goal: string;
}): ContentPlanQualityScorecard {
  const items = params.items;
  const itemCount = items.length || 1;
  const topicTerms = params.topic.toLowerCase().split(/\s+/).filter(Boolean);
  const goalTerms = params.goal.toLowerCase().split(/\s+/).filter(Boolean);

  const relevanceHits = items.filter((it) => {
    const blob = `${it.title} ${it.description}`.toLowerCase();
    return [...topicTerms, ...goalTerms].some((t) => blob.includes(t));
  }).length;
  const relevance = Math.round((relevanceHits / itemCount) * 100);

  const titleSet = new Set(items.map((it) => it.title.trim().toLowerCase()));
  const duplicateCount = Math.max(0, items.length - titleSet.size);
  const diversity = Math.max(0, 100 - duplicateCount * 25);

  const citationsPresent = items.filter((it) => (it.citationChunkIds ?? []).length > 0).length;
  const grounding = Math.round((citationsPresent / itemCount) * 100);

  const practicalityHits = items.filter((it) => it.description.trim().length >= 40).length;
  const practicality = Math.round((practicalityHits / itemCount) * 100);

  const typeSet = new Set(items.map((it) => it.type));
  const formatFit = Math.min(100, typeSet.size * 35);

  const rationaleHits = items.filter((it) => it.rationale.trim().length >= 20).length;
  const consistency = Math.round((rationaleHits / itemCount) * 100);

  const compositeScore = Math.round(
    relevance * 0.25 +
      diversity * 0.2 +
      grounding * 0.2 +
      practicality * 0.15 +
      formatFit * 0.1 +
      consistency * 0.1
  );

  return {
    compositeScore,
    dimensions: {
      relevance,
      diversity,
      grounding,
      practicality,
      formatFit,
      consistency,
    },
    hardFails: {
      missingCitationThresholdBreached: grounding < 70,
      duplicateTitleThresholdBreached: duplicateCount > Math.ceil(itemCount * 0.2),
    },
    notes: [
      `duplicateCount=${duplicateCount}`,
      `citationsPresent=${citationsPresent}/${itemCount}`,
      `typeSpread=${typeSet.size}`,
    ],
  };
}
