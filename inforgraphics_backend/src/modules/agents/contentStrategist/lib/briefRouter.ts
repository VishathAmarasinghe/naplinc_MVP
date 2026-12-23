import type { UserBrief } from "../types";
import { loadColorPresetsFull } from "../services/colorPresets.service";
import { loadFontCombos } from "../services/fontCombos.service";

export type StoryArchetypeId =
  | "announcement_stats"
  | "feature_list"
  | "syllabus_breakdown"
  | "comparison_split";

export type SectionBlueprint = {
  id: string;
  sectionKey: string;
  layoutPatternId: string;
  rowSpanHint: number;
  narrativeRole: string;
  nestedStats?: boolean;
};

export type BriefRouteResult = {
  primaryIntent: string;
  paletteCategory: string;
  fontCategory: string;
  suggestedColorPresetId: string;
  suggestedFontComboId: string;
  alternateColorPresetIds: string[];
  alternateFontComboIds: string[];
  /** Soft narrative hints — Agent 1 chooses final section structure. */
  structureHints: string[];
  suggestedBodySectionCount: { min: number; max: number };
  guidance: string;
};

const ARCHETYPE_META: Record<
  StoryArchetypeId,
  { label: string; sections: SectionBlueprint[] }
> = {
  announcement_stats: {
    label: "Announcement with KPI proof row",
    sections: [
      {
        id: "hero",
        sectionKey: "hero",
        layoutPatternId: "hero_title_subtitle_stats",
        rowSpanHint: 14,
        narrativeRole: "hook",
        nestedStats: true,
      },
      {
        id: "footer",
        sectionKey: "footer",
        layoutPatternId: "footer_body",
        rowSpanHint: 10,
        narrativeRole: "closure",
      },
    ],
  },
  feature_list: {
    label: "Hero + feature highlights + closure",
    sections: [
      {
        id: "hero",
        sectionKey: "hero",
        layoutPatternId: "hero_title_subtitle",
        rowSpanHint: 8,
        narrativeRole: "hook",
      },
      {
        id: "features",
        sectionKey: "features",
        layoutPatternId: "features_row_icons",
        rowSpanHint: 10,
        narrativeRole: "body",
      },
      {
        id: "footer",
        sectionKey: "footer",
        layoutPatternId: "footer_body",
        rowSpanHint: 6,
        narrativeRole: "closure",
      },
    ],
  },
  syllabus_breakdown: {
    label: "Hero + syllabus list + closure",
    sections: [
      {
        id: "hero",
        sectionKey: "hero",
        layoutPatternId: "hero_title_subtitle",
        rowSpanHint: 7,
        narrativeRole: "hook",
      },
      {
        id: "syllabus",
        sectionKey: "syllabus",
        layoutPatternId: "syllabus_list",
        rowSpanHint: 11,
        narrativeRole: "body",
      },
      {
        id: "footer",
        sectionKey: "footer",
        layoutPatternId: "footer_body",
        rowSpanHint: 6,
        narrativeRole: "closure",
      },
    ],
  },
  comparison_split: {
    label: "Hero + two-column comparison + closure",
    sections: [
      {
        id: "hero",
        sectionKey: "hero",
        layoutPatternId: "hero_title_subtitle",
        rowSpanHint: 7,
        narrativeRole: "hook",
      },
      {
        id: "comparison",
        sectionKey: "comparison",
        layoutPatternId: "comparison_two_column",
        rowSpanHint: 11,
        narrativeRole: "body",
      },
      {
        id: "footer",
        sectionKey: "footer",
        layoutPatternId: "footer_body",
        rowSpanHint: 6,
        narrativeRole: "closure",
      },
    ],
  },
};

function hashSeed(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i += 1) {
    h = (h * 31 + text.charCodeAt(i)) >>> 0;
  }
  return h;
}

function briefText(brief: UserBrief): string {
  const parts = [
    brief.topic,
    brief.audience ?? "",
    brief.tone ?? "",
    ...(brief.bullets ?? []),
  ];
  return parts.join("\n").toLowerCase();
}

function bulletCount(brief: UserBrief): number {
  const fromBullets = brief.bullets?.length ?? 0;
  const numberedInTopic = (brief.topic.match(/^\s*\d+[\.\)]/gm) ?? []).length;
  const emojiBullets = (brief.topic.match(/📌|•|–|-\s/g) ?? []).length;
  return Math.max(fromBullets, numberedInTopic, emojiBullets > 2 ? emojiBullets : 0);
}

export function detectStoryArchetype(brief: UserBrief): StoryArchetypeId {
  const text = briefText(brief);
  const bullets = bulletCount(brief);

  if (
    /\bvs\.?\b|\bversus\b|\bcompare\b|\bcomparison\b|\bbefore\b.+\bafter\b/i.test(
      text
    )
  ) {
    return "comparison_split";
  }

  if (bullets >= 4 || /\d+%|\d+\s*%|syllabus|curriculum|covers?:|modules?:/i.test(text)) {
    return "syllabus_breakdown";
  }

  if (
    bullets >= 3 ||
    /\bfeatures?\b|\bbenefits?\b|\bwhy\b|\bhow to\b|\btips?\b/i.test(text)
  ) {
    return "feature_list";
  }

  if (
    /\b\d+×\b|\b\d+\s*(k|m|b|%)\b|\bstat\b|\bmetric\b|\bfree\b|\bnew launch\b/i.test(
      text
    )
  ) {
    return "announcement_stats";
  }

  return bullets >= 2 ? "feature_list" : "announcement_stats";
}

export function detectPaletteCategory(brief: UserBrief): string {
  const text = briefText(brief);
  if (/health|wellness|care|medical/i.test(text)) return "health";
  if (/finance|invest|bank|trust|corporate|b2b|linkedin/i.test(text)) return "corporate";
  if (/nature|eco|green|climate/i.test(text)) return "nature";
  if (/food|recipe|restaurant/i.test(text)) return "food";
  if (/fitness|gym|workout/i.test(text)) return "fitness";
  if (/education|learn|course|certif|exam|academy|training/i.test(text)) return "education";
  if (/minimal|clean|simple/i.test(text)) return "minimal";
  if (/ai|tech|software|developer|code|agent/i.test(text)) return "corporate";
  return "corporate";
}

export function detectFontCategory(archetypeId: StoryArchetypeId): string {
  switch (archetypeId) {
    case "comparison_split":
      return "impactful";
    case "syllabus_breakdown":
      return "classic";
    case "feature_list":
      return "modern";
    default:
      return "featured";
  }
}

export function pickColorPresetId(
  category: string,
  seed: string,
  excludeIds: string[] = []
): string {
  const presets = loadColorPresetsFull().filter(
    (p) =>
      p.category.toLowerCase() === category.toLowerCase() &&
      !excludeIds.includes(p.id)
  );
  const pool =
    presets.length > 0
      ? presets
      : loadColorPresetsFull().filter((p) => !excludeIds.includes(p.id));
  if (pool.length === 0) return "corporate-corporate-blue-light";
  const idx = hashSeed(seed) % pool.length;
  return pool[idx]!.id;
}

export function pickFontComboId(
  category: string,
  seed: string,
  excludeIds: string[] = []
): string {
  let combos = loadFontCombos().filter((c) => !excludeIds.includes(c.id));
  const filtered = combos.filter((c) =>
    c.categories.some((cat) => cat.toLowerCase() === category.toLowerCase())
  );
  if (filtered.length > 0) combos = filtered;
  if (combos.length === 0) combos = loadFontCombos();
  const idx = hashSeed(`${seed}:font`) % combos.length;
  return combos[idx]!.id;
}

export function listAlternateColorPresetIds(
  category: string,
  currentId: string,
  limit = 4
): string[] {
  return loadColorPresetsFull()
    .filter(
      (p) =>
        p.category.toLowerCase() === category.toLowerCase() && p.id !== currentId
    )
    .slice(0, limit)
    .map((p) => p.id);
}

export function listAlternateFontComboIds(
  category: string,
  currentId: string,
  limit = 4
): string[] {
  return loadFontCombos()
    .filter(
      (c) =>
        c.id !== currentId &&
        c.categories.some((cat) => cat.toLowerCase() === category.toLowerCase())
    )
    .slice(0, limit)
    .map((c) => c.id);
}

export function routeBrief(
  brief: UserBrief,
  designSeed = "default"
): BriefRouteResult {
  const archetypeId = detectStoryArchetype(brief);
  const paletteCategory = detectPaletteCategory(brief);
  const fontCategory = detectFontCategory(archetypeId);
  const suggestedColorPresetId = pickColorPresetId(
    paletteCategory,
    `${brief.topic}:${designSeed}`
  );
  const suggestedFontComboId = pickFontComboId(
    fontCategory,
    `${brief.topic}:${designSeed}`
  );

  const primaryIntent = /persuade|buy|sign up|cta/i.test(briefText(brief))
    ? "persuade"
    : /teach|learn|guide|how/i.test(briefText(brief))
      ? "teach"
      : "inform";

  return {
    primaryIntent,
    paletteCategory,
    fontCategory,
    suggestedColorPresetId,
    suggestedFontComboId,
    alternateColorPresetIds: listAlternateColorPresetIds(
      paletteCategory,
      suggestedColorPresetId
    ),
    alternateFontComboIds: listAlternateFontComboIds(
      fontCategory,
      suggestedFontComboId
    ),
    structureHints: buildStructureHints(archetypeId, brief),
    suggestedBodySectionCount: suggestedBodySectionCount(archetypeId, brief),
    guidance: buildRouteGuidance(archetypeId, brief),
  };
}

function buildStructureHints(
  archetypeId: StoryArchetypeId,
  brief: UserBrief
): string[] {
  const bullets = bulletCount(brief);
  const base = [
    "Include one header band (hook + title/subtitle).",
    "Include one or more body bands with clear layoutIntent per section.",
    "Include one footer band with CTA or takeaway.",
  ];
  switch (archetypeId) {
    case "feature_list":
      return [
        ...base,
        `Consider ${Math.min(Math.max(bullets, 3), 4)} body sections highlighting distinct features or proof points.`,
        "Numbered or icon-led list cards work well for feature rows.",
      ];
    case "syllabus_breakdown":
      return [
        ...base,
        `Consider ${Math.min(Math.max(bullets, 3), 5)} body sections — one idea per user bullet when bullets exist.`,
        "List-style cards suit step-by-step or syllabus narratives.",
      ];
    case "comparison_split":
      return [
        ...base,
        "A two-column body row (left vs right) can express contrast from the brief.",
        "Comparison or split cards fit side-by-side layouts.",
      ];
    default:
      return [
        ...base,
        "A stats or KPI row in the body can support announcement-style posts.",
        "Mix full-width and multi-column body rows for scanability.",
      ];
  }
}

function suggestedBodySectionCount(
  archetypeId: StoryArchetypeId,
  brief: UserBrief
): { min: number; max: number } {
  const bullets = bulletCount(brief);
  switch (archetypeId) {
    case "feature_list":
      return { min: 2, max: Math.min(5, Math.max(3, bullets || 4)) };
    case "syllabus_breakdown":
      return { min: 2, max: Math.min(6, Math.max(4, bullets || 5)) };
    case "comparison_split":
      return { min: 1, max: 3 };
    default:
      return { min: 2, max: Math.min(5, Math.max(2, bullets || 3)) };
  }
}

function buildRouteGuidance(archetypeId: StoryArchetypeId, brief: UserBrief): string {
  const profile = ARCHETYPE_META[archetypeId].label;
  return [
    `Brief fits a "${profile}" narrative — structure sections freely from the topic.`,
    "Use layoutIntent to describe columns, alignment, and visual rhythm per section.",
    brief.bullets?.length
      ? `User provided ${brief.bullets.length} bullet(s); expand into body sections where helpful.`
      : "Sparse brief: enrich with multiple substantive body sections.",
  ].join(" ");
}

export function primaryPatternForArchetype(archetypeId: StoryArchetypeId): string {
  switch (archetypeId) {
    case "feature_list":
      return "feature_highlights";
    case "syllabus_breakdown":
      return "list_breakdown";
    case "comparison_split":
      return "comparison";
    default:
      return "statistical";
  }
}
