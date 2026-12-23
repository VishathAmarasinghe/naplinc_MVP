import type { UserBrief } from "../shared/contracts/userBrief.schema";
import type { IntentRoute, StoryArchetypeId } from "../shared/contracts/intentRoute.schema";
import { loadColorPresetsFull, loadFontCombos } from "../shared/catalog";

export type { StoryArchetypeId };

const ARCHETYPE_LABELS: Record<StoryArchetypeId, string> = {
  announcement_stats: "Announcement with KPI proof row",
  feature_list: "Feature highlights narrative",
  syllabus_breakdown: "Structured topic breakdown",
  comparison_split: "Two-sided comparison",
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

function buildArchetypeGuidance(
  archetypeId: StoryArchetypeId,
  brief: UserBrief
): string {
  const bullets = bulletCount(brief);
  switch (archetypeId) {
    case "feature_list":
      return `Narrative style: feature_list. Invent 2–4 sections with unique ids. Include a hook opening, a proof section with ${Math.min(Math.max(bullets, 3), 4)} feature blocks, and a closure section. Do not use predefined section names like hero or footer.`;
    case "syllabus_breakdown":
      return `Narrative style: syllabus_breakdown. Invent sections with unique ids: opening hook, structured list section with ${Math.min(Math.max(bullets, 4), 5)} list_item blocks, and closure.`;
    case "comparison_split":
      return "Narrative style: comparison_split. Invent sections with unique ids: opening, two-column comparison proof, and closure.";
    default:
      return "Narrative style: announcement_stats. Invent sections with unique ids: opening hook with title/subtitle and up to 3 KPI blocks, plus closure section.";
  }
}

export function routeBrief(brief: UserBrief, designSeed = "default"): IntentRoute {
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
    archetypeId,
    archetypeLabel: ARCHETYPE_LABELS[archetypeId],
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
    sectionBlueprint: [],
    rowBudgetSum: 24,
    guidance: buildArchetypeGuidance(archetypeId, brief),
  };
}
