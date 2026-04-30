import { evaluatePlanQuality } from "./contentPlanning.evaluation";

function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(message);
  }
}

export function runContentPlanningEvaluationSpecs() {
  const quality = evaluatePlanQuality({
    topic: "Personal branding for SaaS founders",
    goal: "Build authority",
    items: [
      {
        sequence: 1,
        title: "How founders can build trust with shipping updates",
        type: "TEXT",
        description:
          "Explain a practical weekly posting cadence with specific progress updates and proof points.",
        rationale: "Matches founder audience and authority goal.",
        citationChunkIds: ["chunk-1"],
      },
      {
        sequence: 2,
        title: "Founder storytelling framework for product lessons",
        type: "CAROUSEL",
        description:
          "Break down a reusable storytelling sequence that turns mistakes into educational content.",
        rationale: "Improves authority and actionable learning.",
        citationChunkIds: ["chunk-2"],
      },
    ],
  });

  assert(quality.compositeScore >= 60, "Expected non-trivial quality score");
  assert(
    quality.hardFails.missingCitationThresholdBreached === false,
    "Expected citation hard-fail to remain false"
  );
}
