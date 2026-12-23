import type { IntentRoute } from "../../shared/contracts/intentRoute.schema";
import type { UserBrief } from "../../shared/contracts/userBrief.schema";
import type {
  SemanticLayoutSpec,
  SemanticSection,
} from "../../shared/contracts/semanticLayoutSpec.schema";
import type { StrategyToolContext } from "../strategyToolContext";
import { getColorPresetById, getFontComboById } from "../../shared/catalog";

function titleFromBrief(brief: UserBrief): string {
  const topic = brief.topic.trim();
  return topic.length > 60 ? `${topic.slice(0, 57)}...` : topic;
}

function distributeRowSpans(count: number): number[] {
  const base = Math.floor(24 / count);
  const remainder = 24 - base * count;
  return Array.from({ length: count }, (_, i) => base + (i < remainder ? 1 : 0));
}

function buildOpeningSection(
  brief: UserBrief,
  title: string,
  rowSpanHint: number,
  withKpis: boolean
): SemanticSection {
  const bullets = brief.bullets ?? [];
  const blocks: SemanticSection["blocks"] = [
    { type: "text", role: "title", content: title },
    {
      type: "text",
      role: "subtitle",
      content: brief.audience ? `For ${brief.audience}` : "Key ideas at a glance",
    },
  ];
  if (withKpis) {
    blocks.push(
      { type: "kpi", value: "3×", label: "Clarity", iconKey: "kpi-1" },
      {
        type: "kpi",
        value: String(bullets.length || 5),
        label: "Topics",
        iconKey: "kpi-2",
      },
      { type: "kpi", value: "Free", label: "Access", iconKey: "kpi-3" }
    );
  }
  return {
    id: "opening",
    purpose: "Hook the viewer with the core message",
    narrativeRole: "hook",
    rowSpanHint,
    blocks,
    notesForAgent2: "Opening hook zone.",
  };
}

function buildProofSection(
  route: IntentRoute,
  brief: UserBrief,
  rowSpanHint: number
): SemanticSection {
  const bullets = brief.bullets ?? [];
  const archetype = route.archetypeId;

  if (archetype === "feature_list") {
    const featureBullets = bullets.slice(0, 4);
    return {
      id: "feature-highlights",
      purpose: "Highlight key benefits",
      narrativeRole: "proof",
      rowSpanHint,
      blocks: (featureBullets.length ? featureBullets : ["Fast", "Clear", "Trusted"]).map(
        (text, i) => ({
          type: "feature" as const,
          content: text.slice(0, 48),
          iconKey: `feature-${i + 1}`,
        })
      ),
    };
  }

  if (archetype === "syllabus_breakdown") {
    const items = bullets.slice(0, 5);
    return {
      id: "topic-breakdown",
      purpose: "Structured breakdown of topics",
      narrativeRole: "proof",
      rowSpanHint,
      blocks: (items.length ? items : ["Topic 1", "Topic 2", "Topic 3", "Topic 4"]).map(
        (text) => ({
          type: "list_item" as const,
          content: text.slice(0, 80),
        })
      ),
    };
  }

  if (archetype === "comparison_split") {
    return {
      id: "side-by-side",
      purpose: "Contrast two sides of the story",
      narrativeRole: "proof",
      rowSpanHint,
      blocks: [
        {
          type: "text",
          role: "title",
          content: bullets[0]?.slice(0, 60) ?? "Before",
        },
        {
          type: "text",
          role: "title",
          content: bullets[1]?.slice(0, 60) ?? "After",
        },
      ],
    };
  }

  return {
    id: "data-proof",
    purpose: "Supporting proof points",
    narrativeRole: "proof",
    rowSpanHint,
    blocks: bullets.slice(0, 3).map((text, i) => ({
      type: "feature" as const,
      content: text.slice(0, 48),
      iconKey: `proof-${i + 1}`,
    })),
  };
}

function buildClosureSection(brief: UserBrief, rowSpanHint: number): SemanticSection {
  const bullets = brief.bullets ?? [];
  return {
    id: "closing",
    purpose: "Close with a memorable takeaway",
    narrativeRole: "closure",
    rowSpanHint,
    blocks: [
      {
        type: "text",
        role: "body",
        content:
          bullets[0]?.slice(0, 200) ??
          "Designed for fast scanning on LinkedIn.",
      },
    ],
  };
}

export function buildFallbackSemanticSpec(
  brief: UserBrief,
  route: IntentRoute
): SemanticLayoutSpec {
  const title = titleFromBrief(brief);
  const preset = getColorPresetById(route.suggestedColorPresetId);
  const combo = getFontComboById(route.suggestedFontComboId);

  const withKpis = route.archetypeId === "announcement_stats";
  const spans = distributeRowSpans(3);
  const sections: SemanticSection[] = [
    buildOpeningSection(brief, title, spans[0]!, withKpis),
    buildProofSection(route, brief, spans[1]!),
    buildClosureSection(brief, spans[2]!),
  ];

  const icons: SemanticLayoutSpec["icons"] = {
    "kpi-1": { prefix: "material-symbols", name: "speed" },
    "kpi-2": { prefix: "material-symbols", name: "grid-view" },
    "kpi-3": { prefix: "material-symbols", name: "verified" },
    "feature-1": { prefix: "material-symbols", name: "star" },
    "feature-2": { prefix: "material-symbols", name: "bolt" },
    "feature-3": { prefix: "material-symbols", name: "verified" },
    "proof-1": { prefix: "material-symbols", name: "check-circle" },
    "proof-2": { prefix: "material-symbols", name: "trending-up" },
    "proof-3": { prefix: "material-symbols", name: "verified" },
  };

  return {
    version: 2,
    archetypeId: route.archetypeId,
    memorySentence:
      brief.topic.length > 120 ? `${brief.topic.slice(0, 117)}...` : brief.topic,
    coreInsight: route.guidance,
    priorityOrder: sections.map((s) => s.id),
    sections,
    designIntent: {
      paletteCategory: route.paletteCategory,
      fontCategory: route.fontCategory,
      colorPresetId: preset?.id ?? route.suggestedColorPresetId,
      fontComboId: combo?.id ?? route.suggestedFontComboId,
      iconTheme: "material-symbols",
    },
    icons,
    meta: {
      canvasPreset: brief.canvasPreset ?? "linkedin_1_1",
      routeGuidance: route.guidance,
      chatSummary: `Fallback plan (${route.archetypeLabel}) for "${title}".`,
    },
  };
}

export function applyFallbackFromRoute(
  ctx: StrategyToolContext,
  route: IntentRoute
): SemanticLayoutSpec {
  return buildFallbackSemanticSpec(ctx.userBrief, route);
}
