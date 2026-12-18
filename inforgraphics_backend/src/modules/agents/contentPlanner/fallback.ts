import { nanoid } from "../../../lib/nanoid";
import type { ContentPlan } from "../../../types/contentPlan";

export type BriefInput = {
  topic: string;
  audience?: string;
  tone?: string;
  bullets?: string[];
};

export function buildFallbackContentPlan(brief: BriefInput): ContentPlan {
  const topic = brief.topic.trim() || "Your topic";
  const audience = brief.audience?.trim() || "professionals on LinkedIn";
  const tone = brief.tone?.trim() || "clear and confident";

  const heroId = nanoid();
  const comparisonId = nanoid();
  const statsId = nanoid();
  const footerId = nanoid();

  const bullets = brief.bullets?.filter(Boolean) ?? [
    "Key insight one",
    "Key insight two",
    "Key insight three",
  ];

  return {
    schemaVersion: 1,
    title: topic,
    sections: [
      {
        id: heroId,
        type: "hero",
        blocks: [
          { id: nanoid(), kind: "title", text: topic },
          { id: nanoid(), kind: "subtitle", text: `For ${audience}` },
          {
            id: nanoid(),
            kind: "body",
            text: `A ${tone} overview of what matters most — designed for LinkedIn engagement.`,
          },
        ],
      },
      {
        id: comparisonId,
        type: "comparison",
        blocks: [
          { id: nanoid(), kind: "comparison_left_title", text: "Before" },
          { id: nanoid(), kind: "comparison_right_title", text: "After" },
          {
            id: nanoid(),
            kind: "comparison_left_body",
            text: "Manual slides and inconsistent layouts slow your team down.",
          },
          {
            id: nanoid(),
            kind: "comparison_right_body",
            text: "Structured AI plans compile into pixel-perfect infographic layouts.",
          },
        ],
      },
      {
        id: statsId,
        type: "stats",
        blocks: [
          { id: nanoid(), kind: "stat", text: "3×" },
          { id: nanoid(), kind: "stat_label", text: "Faster drafts" },
          { id: nanoid(), kind: "stat", text: "12" },
          { id: nanoid(), kind: "stat_label", text: "Grid columns" },
          { id: nanoid(), kind: "stat", text: "1:1" },
          { id: nanoid(), kind: "stat_label", text: "LinkedIn ready" },
        ],
      },
      {
        id: footerId,
        type: "footer",
        blocks: [
          {
            id: nanoid(),
            kind: "body",
            text: bullets.map((b) => `• ${b}`).join("\n"),
          },
          { id: nanoid(), kind: "subtitle", text: "Save • Share • Post on LinkedIn" },
        ],
      },
    ],
  };
}
