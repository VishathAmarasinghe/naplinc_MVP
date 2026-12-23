import { routeBrief } from "./lib/briefRouter";
import type { ContentPlan } from "./schemas/contentPlan.schema";
import type { UserBrief } from "./types";

export function buildFallbackContentPlan(brief: UserBrief): ContentPlan {
  const route = routeBrief(brief);
  const topic = brief.topic.trim();
  const bullets = brief.bullets ?? [];

  const bodySections = bullets.length
    ? bullets.slice(0, 4).map((bullet, i) => ({
        id: `body_${i + 1}`,
        band: "body" as const,
        order: i + 2,
        purpose: `Expand on: ${bullet.slice(0, 80)}`,
        layoutIntent:
          i % 2 === 0
            ? "Full-width row with a card containing title and short body text"
            : "Two equal columns comparing points related to the topic",
        content: {
          title: bullet.slice(0, 60),
          body: bullet,
          items: [{ title: bullet, description: "" }],
        },
        notesForDesigner: "Use clear hierarchy and comfortable spacing",
      }))
    : [
        {
          id: "body_context",
          band: "body" as const,
          order: 2,
          purpose: "Explain why this topic matters now",
          layoutIntent:
            "Single full-width content card with icon, title, and 2–3 short paragraphs",
          content: {
            title: "Why it matters",
            paragraphs: [
              `${topic} affects how professionals plan content.`,
              "Use these points to stay ahead of changes.",
            ],
          },
        },
        {
          id: "body_compare",
          band: "body" as const,
          order: 3,
          purpose: "Contrast recommended vs discouraged actions",
          layoutIntent:
            "Two equal columns: left positive list with green accent, right negative list with red accent",
          content: {
            leftColumn: {
              label: "Do",
              items: ["Focus on value", "Post consistently"],
            },
            rightColumn: {
              label: "Avoid",
              items: ["Engagement bait", "Low-effort reposts"],
            },
          },
        },
      ];

  return {
    schemaVersion: 2,
    canvasPreset: brief.canvasPreset ?? "linkedin_1_1",
    title: topic.slice(0, 120),
    thinkingTrace: {
      realMessage: `Explain ${topic} for LinkedIn professionals`,
      coreInsight: route.guidance.slice(0, 200) || topic,
      memorySentence: topic.slice(0, 120),
      primaryIntent: "inform",
      storyStructure: { primaryPattern: "layered_education" },
    },
    designGuidance: {
      memorySentenceRole: "Anchor the header title",
      eyeFlow: "Header → body rows top to bottom → footer CTA",
      density: "balanced",
      designDecisions: {
        palette: route.paletteCategory,
        fonts: route.fontCategory,
        iconCollection: "material-symbols for clarity",
        layoutStory: "Header and footer bands with multi-row body grid",
      },
    },
    designSystem: {
      colorPresetId: route.suggestedColorPresetId,
      colorPresetName: route.suggestedColorPresetId,
      fontComboId: route.suggestedFontComboId,
      fontComboLabel: route.suggestedFontComboId,
      emotionRationale: `Fallback palette for ${route.paletteCategory}`,
    },
    sections: [
      {
        id: "hero_header",
        band: "header",
        order: 1,
        purpose: "Capture attention with the main topic",
        layoutIntent:
          "Full width centered title with optional highlight word and subtitle beneath",
        content: {
          title: topic,
          subtitle:
            brief.audience ??
            "A practical breakdown for LinkedIn creators and teams",
        },
      },
      ...bodySections,
      {
        id: "footer_cta",
        band: "footer",
        order: bodySections.length + 2,
        purpose: "Drive a clear next step",
        layoutIntent:
          "Full-width footer with headline, primary CTA line, and optional follow prompt",
        content: {
          headline: "Save this framework for your next post",
          cta: "Follow for more breakdowns like this",
        },
      },
    ],
    iconCollectionLock: {
      prefix: "material-symbols",
      rationale: "Neutral professional icons",
    },
    enrichmentNotes: bullets.length
      ? `Expanded ${bullets.length} user bullets into body sections`
      : "Sparse brief expanded to header + 2 body rows + footer",
    chatSummary: `Fallback content plan for “${topic}” with ${bodySections.length} body section(s).`,
  };
}
