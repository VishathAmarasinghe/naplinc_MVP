import type { ContentPlan } from "../schemas/contentPlan.schema";
import type { StrategistHandoff } from "../types";

/**
 * Bridge ContentPlan → legacy StrategistHandoff until Layout Compiler accepts PostDesignSpec (Phase R2).
 */
export function contentPlanToStrategistHandoff(plan: ContentPlan): StrategistHandoff {
  const header = plan.sections.find((s) => s.band === "header");
  const footer = plan.sections.find((s) => s.band === "footer");
  const bodySections = plan.sections.filter((s) => s.band === "body");

  const heroBlocks = header
    ? Object.entries(header.content).map(([key, value], i) => ({
        blockId: `header_${key}`,
        blockType: key === "title" ? "title_block" : "text_block",
        priority: key === "title" ? ("L1" as const) : ("L2" as const),
        textRole:
          key === "title"
            ? ("title" as const)
            : key === "subtitle"
              ? ("subtitle" as const)
              : ("body" as const),
        content: typeof value === "string" ? value : JSON.stringify(value),
        blockPurpose: `Header ${key} from content plan`,
      }))
    : [
        {
          blockId: "header_title",
          blockType: "title_block",
          priority: "L1" as const,
          textRole: "title" as const,
          content: plan.title,
          blockPurpose: "Header title",
        },
      ];

  const bodyAsSections = bodySections.map((section, i) => ({
    id: section.id,
    sectionKey: section.id,
    layoutPatternId: "layered_sections",
    narrativeRole: i === 0 ? "context" : "proof",
    sectionPurpose: section.purpose,
    rowBudgetRationale: "Body band — HTML layout designed by Agent 2",
    rowSpanHint: Math.max(4, Math.floor(14 / Math.max(bodySections.length, 1))),
    notesForAgent2: `${section.layoutIntent}${section.notesForDesigner ? ` ${section.notesForDesigner}` : ""}`,
    blocks: [
      {
        blockId: `${section.id}_body`,
        blockType: "body_block",
        priority: "L2" as const,
        textRole: "body" as const,
        content: JSON.stringify(section.content),
        blockPurpose: section.purpose,
      },
    ],
  }));

  const footerContent = footer?.content ?? {};
  const footerBlocks = Object.entries(footerContent).map(([key, value]) => ({
    blockId: `footer_${key}`,
    blockType: "text_block",
    priority: "L3" as const,
    textRole: key === "cta" ? ("label" as const) : ("body" as const),
    content: typeof value === "string" ? value : JSON.stringify(value),
    blockPurpose: `Footer ${key}`,
  }));

  const topSections = [
    {
      id: header?.id ?? "hero",
      sectionKey: "hero",
      layoutPatternId: "hero_title_subtitle_stats",
      narrativeRole: "hook",
      sectionPurpose: header?.purpose ?? "Capture attention",
      rowBudgetRationale: "Header band in fixed canvas",
      rowSpanHint: 8,
      notesForAgent2: header?.layoutIntent ?? "Header layout",
      blocks: heroBlocks,
    },
    ...bodyAsSections,
    {
      id: footer?.id ?? "footer",
      sectionKey: "footer",
      layoutPatternId: "footer_body",
      narrativeRole: "closure",
      sectionPurpose: footer?.purpose ?? "Close with CTA",
      rowBudgetRationale: "Footer band in fixed canvas",
      rowSpanHint: 6,
      notesForAgent2: footer?.layoutIntent ?? "Footer layout",
      blocks:
        footerBlocks.length > 0
          ? footerBlocks
          : [
              {
                blockId: "footer_body",
                blockType: "text_block",
                priority: "L3" as const,
                textRole: "body" as const,
                content: plan.chatSummary,
                blockPurpose: "Footer closure",
              },
            ],
    },
  ];

  const rowSum = topSections.reduce((s, sec) => s + sec.rowSpanHint, 0);
  const scale = rowSum > 24 ? 24 / rowSum : 1;
  if (scale < 1) {
    for (const sec of topSections) {
      sec.rowSpanHint = Math.max(2, Math.floor(sec.rowSpanHint * scale));
    }
  }

  return {
    schemaVersion: 1,
    thinkingTrace: {
      realMessage: plan.thinkingTrace.realMessage,
      coreInsight: plan.thinkingTrace.coreInsight,
      memorySentence: plan.thinkingTrace.memorySentence,
      primaryIntent: plan.thinkingTrace.primaryIntent,
      secondaryIntent: plan.thinkingTrace.secondaryIntent,
      assumptions: plan.thinkingTrace.assumptions,
      storyStructure: {
        primaryPattern:
          plan.thinkingTrace.storyStructure?.primaryPattern ?? "layered",
      },
      cognitiveLoadNotes: plan.thinkingTrace.cognitiveLoadNotes,
    },
    compilerGuidance: {
      memorySentenceRole: plan.designGuidance.memorySentenceRole,
      eyeFlow: plan.designGuidance.eyeFlow,
      designDecisions: plan.designGuidance.designDecisions,
    },
    canvasPreset: plan.canvasPreset,
    title: plan.title,
    designSystem: plan.designSystem,
    globalGridPlan: {
      columns: 12,
      rows: 24,
      gutter: 24,
      safeArea: { top: 20, right: 20, bottom: 20, left: 20 },
      rowBudgetSum: Math.min(
        24,
        topSections.reduce((s, sec) => s + sec.rowSpanHint, 0)
      ),
      spacingDensity:
        plan.designGuidance.density === "dense"
          ? "compact"
          : plan.designGuidance.density === "airy"
            ? "airy"
            : "balanced",
    },
    narrativeFlow: topSections.map((s, i) => ({
      order: i + 1,
      role: s.narrativeRole,
      sectionId: s.id,
    })),
    sections: topSections,
    iconCollectionLock: plan.iconCollectionLock,
    chatSummary: plan.chatSummary,
  };
}
