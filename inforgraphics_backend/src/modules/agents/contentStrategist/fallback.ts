import type { UserBrief, StrategistHandoff } from "./types";

/**
 * Deterministic handoff when OPENAI_API_KEY is missing or the agent fails.
 */
export function buildFallbackStrategistHandoff(brief: UserBrief): StrategistHandoff {
  const topic = brief.topic.trim();
  const title =
    topic.length > 60 ? `${topic.slice(0, 57)}...` : topic;

  return {
    schemaVersion: 1,
    thinkingTrace: {
      realMessage: topic,
      coreInsight: "A clear visual summary helps professionals scan LinkedIn faster.",
      memorySentence:
        topic.length > 120 ? `${topic.slice(0, 117)}...` : topic,
      primaryIntent: "inform",
      assumptions: brief.audience
        ? []
        : ["Audience: LinkedIn professionals (inferred)"],
      storyStructure: {
        primaryPattern: "statistical",
        hybridPatterns: [],
      },
      cognitiveLoadNotes: "Fallback handoff — minimal sections for reliability.",
    },
    canvasPreset: brief.canvasPreset ?? "linkedin_1_1",
    title,
    designSystem: {
      colorPresetId: "corporate-corporate-blue-light",
      colorPresetName: "Corporate Blue Light",
      fontComboId: "dm-serif-dm-sans",
      fontComboLabel: "DM Serif + DM Sans",
      emotionRationale: "Default trust palette for professional topics",
    },
    globalGridPlan: {
      columns: 12,
      rows: 24,
      gutter: 24,
      safeArea: { top: 20, right: 20, bottom: 20, left: 20 },
      rowBudgetSum: 24,
      spacingDensity: "balanced",
    },
    narrativeFlow: [
      { order: 1, role: "hook", sectionId: "hero" },
      { order: 2, role: "closure", sectionId: "footer" },
    ],
    sections: [
      {
        id: "hero",
        sectionKey: "hero",
        sectionType: "hero",
        layoutPatternId: "hero_title_subtitle_stats",
        narrativeRole: "hook",
        rowSpanHint: 14,
        priority: "L1",
        notesForAgent2:
          "Center title and subtitle. Three stat cards at bottom, 4 columns each.",
        blocks: [
          {
            blockId: "hero-title",
            blockType: "header_block",
            priority: "L1",
            textRole: "title",
            content: title,
            typographyHints: {
              textAlign: "center",
              textTransform: "capitalize",
              fontWeight: 800,
            },
          },
          {
            blockId: "hero-subtitle",
            blockType: "text_block",
            priority: "L2",
            textRole: "subtitle",
            content: brief.audience
              ? `For ${brief.audience}`
              : "Key ideas at a glance",
            typographyHints: { textAlign: "center", italic: true },
          },
        ],
        nestedSections: [
          {
            id: "hero-stats",
            sectionKey: "stats",
            sectionType: "stats",
            layoutPatternId: "stats_row_cards",
            rowSpanHint: 4,
            blocks: [
              {
                blockId: "stat-1",
                blockType: "kpi_block",
                priority: "L2",
                cardVariantHint: "elevated",
                content: { value: "3×", label: "Clarity" },
                iconSemantic: { prefix: "material-symbols", name: "speed" },
              },
              {
                blockId: "stat-2",
                blockType: "kpi_block",
                priority: "L2",
                cardVariantHint: "gradient",
                content: { value: "12", label: "Columns" },
                iconSemantic: { prefix: "material-symbols", name: "grid-view" },
              },
              {
                blockId: "stat-3",
                blockType: "kpi_block",
                priority: "L2",
                cardVariantHint: "outline",
                content: { value: "24", label: "Rows" },
                iconSemantic: { prefix: "material-symbols", name: "verified" },
              },
            ],
          },
        ],
      },
      {
        id: "footer",
        sectionKey: "footer",
        sectionType: "footer",
        layoutPatternId: "footer_body",
        narrativeRole: "closure",
        rowSpanHint: 10,
        priority: "L3",
        notesForAgent2: "Body text centered in lower rows.",
        blocks: [
          {
            blockId: "footer-body",
            blockType: "text_block",
            priority: "L3",
            textRole: "body",
            content:
              brief.bullets?.length && brief.bullets[0]
                ? brief.bullets[0].slice(0, 200)
                : "Designed for fast scanning on LinkedIn.",
            typographyHints: { textAlign: "justified" },
          },
        ],
      },
    ],
    iconCollectionLock: {
      prefix: "material-symbols",
      rationale: "Default stroke icons for professional infographics",
    },
    chatSummary: `Fallback infographic plan for "${title}" using Corporate Blue Light and DM Serif + DM Sans. Hero with title, subtitle, and three KPI placeholders; footer with supporting copy.`,
  };
}
