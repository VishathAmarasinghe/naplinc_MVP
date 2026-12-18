import type { ContentStrategistRunContext } from "../types";

type RawRecord = Record<string, unknown>;

const VALID_INTENTS = new Set([
  "teach",
  "inform",
  "persuade",
  "compare",
  "guide",
  "analyze",
  "inspire",
]);

const KPI_BLOCK_TYPES = new Set([
  "kpi_block",
  "kpi",
  "stat",
  "stat_block",
  "metric",
]);

function isKpiLikeBlock(block: RawRecord): boolean {
  const bt = String(block.blockType ?? "").toLowerCase();
  if (KPI_BLOCK_TYPES.has(bt) || bt.includes("kpi")) return true;
  if (block.textRole === "stat") return true;
  if (block.iconSemantic && !block.textRole) return true;
  return false;
}

function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  return s.slice(0, max);
}

function normalizeKpiContent(content: unknown): { value: string; label: string } {
  if (typeof content === "string") {
    const value = truncate(content.trim(), 8);
    return { value: value || "—", label: "Metric" };
  }

  if (content && typeof content === "object" && !Array.isArray(content)) {
    const o = content as RawRecord;
    const value = truncate(
      String(o.value ?? o.stat ?? o.statValue ?? o.number ?? o.metric ?? "—").trim(),
      8
    );
    const label = truncate(
      String(o.label ?? o.statLabel ?? o.caption ?? o.name ?? "Metric").trim(),
      28
    );
    return { value: value || "—", label: label || "Metric" };
  }

  return { value: "—", label: "Metric" };
}

function normalizeTextContent(content: unknown): string {
  if (typeof content === "string") return content;
  if (content && typeof content === "object" && !Array.isArray(content)) {
    const o = content as RawRecord;
    if (typeof o.text === "string") return o.text;
    if (typeof o.value === "string" && typeof o.label === "string") {
      return `${o.value} ${o.label}`.trim();
    }
  }
  return String(content ?? "");
}

function normalizeBlock(block: RawRecord): RawRecord {
  const out: RawRecord = { ...block };

  if (isKpiLikeBlock(block)) {
    out.blockType = "kpi_block";
    out.content = normalizeKpiContent(block.content);
    if (!out.priority) out.priority = "L2";
    if (!out.textRole) out.textRole = "stat";
  } else {
    out.content = normalizeTextContent(block.content);
    const role = block.textRole as string | undefined;
    const bt = String(block.blockType ?? "").toLowerCase();
    if (role === "title" || bt === "header" || bt === "header_block") {
      out.blockType = "header_block";
    } else if (role === "subtitle") {
      out.blockType = "text_block";
    } else if (role === "body") {
      out.blockType = "text_block";
    } else if (!block.blockType) {
      out.blockType = "text_block";
    }
  }

  return out;
}

function normalizeSection(section: RawRecord): RawRecord {
  const blocks = Array.isArray(section.blocks)
    ? (section.blocks as RawRecord[]).map(normalizeBlock)
    : [];

  const kpiBlocks: RawRecord[] = [];
  const textBlocks: RawRecord[] = [];

  for (const block of blocks) {
    if (isKpiLikeBlock(block)) {
      kpiBlocks.push(block);
    } else {
      textBlocks.push(block);
    }
  }

  let nestedSections = Array.isArray(section.nestedSections)
    ? (section.nestedSections as RawRecord[]).map(normalizeSection)
    : [];

  const layoutId = String(section.layoutPatternId ?? "");
  const isHero = section.sectionKey === "hero" || section.id === "hero";

  if (isHero && kpiBlocks.length > 0) {
    const hasStatsNested = nestedSections.some(
      (n) => n.sectionKey === "stats" || n.id === "hero-stats"
    );
    if (!hasStatsNested) {
      nestedSections = [
        ...nestedSections,
        {
          id: "hero-stats",
          sectionKey: "stats",
          sectionType: "stats",
          layoutPatternId: "stats_row_cards",
          rowSpanHint: 4,
          blocks: kpiBlocks,
        },
      ];
    }
  } else if (kpiBlocks.length > 0 && textBlocks.length === 0) {
    textBlocks.push({
      blockId: `${String(section.id ?? "section")}-title`,
      blockType: "header_block",
      priority: "L1",
      textRole: "title",
      content: "Overview",
    });
  }

  const finalBlocks =
    isHero && kpiBlocks.length > 0 ? textBlocks : [...textBlocks, ...kpiBlocks];

  return {
    ...section,
    layoutPatternId: layoutId || "layered_sections",
    rowSpanHint:
      typeof section.rowSpanHint === "number"
        ? Math.min(24, Math.max(1, Math.floor(section.rowSpanHint)))
        : 10,
    blocks: finalBlocks.map(normalizeBlock),
    nestedSections: nestedSections.length ? nestedSections : undefined,
  };
}

function ensureFooterSection(sections: RawRecord[]): RawRecord[] {
  if (sections.length >= 2) return sections;

  const hero = sections[0] ?? {
    id: "hero",
    sectionKey: "hero",
    layoutPatternId: "hero_title_subtitle_stats",
    rowSpanHint: 14,
    blocks: [
      {
        blockId: "hero-title",
        blockType: "header_block",
        textRole: "title",
        content: "Infographic",
      },
    ],
  };

  const footer: RawRecord = {
    id: "footer",
    sectionKey: "footer",
    sectionType: "footer",
    layoutPatternId: "footer_body",
    narrativeRole: "closure",
    rowSpanHint: 10,
    priority: "L3",
    notesForAgent2: "Body text in lower rows.",
    blocks: [
      {
        blockId: "footer-body",
        blockType: "text_block",
        priority: "L3",
        textRole: "body",
        content: "Designed for fast scanning on LinkedIn.",
        typographyHints: { textAlign: "justified" },
      },
    ],
  };

  return [normalizeSection(hero), normalizeSection(footer)];
}

function applyRunContextDesignSystem(
  raw: RawRecord,
  runContext: ContentStrategistRunContext
): void {
  const ds = (raw.designSystem ?? {}) as RawRecord;
  if (runContext.selectedColorPresetId) {
    ds.colorPresetId = runContext.selectedColorPresetId;
    if (runContext.selectedColorPresetName) {
      ds.colorPresetName = runContext.selectedColorPresetName;
    }
  }
  if (runContext.selectedFontComboId) {
    ds.fontComboId = runContext.selectedFontComboId;
    if (runContext.selectedFontComboLabel) {
      ds.fontComboLabel = runContext.selectedFontComboLabel;
    }
  }
  raw.designSystem = ds;
}

function normalizeGlobalGridPlan(raw: RawRecord): void {
  const plan = (raw.globalGridPlan ?? {}) as RawRecord;
  plan.columns = 12;
  plan.rows = 24;
  if (typeof plan.gutter !== "number") plan.gutter = 24;
  if (!plan.safeArea || typeof plan.safeArea !== "object") {
    plan.safeArea = { top: 20, right: 20, bottom: 20, left: 20 };
  }
  if (!plan.spacingDensity) plan.spacingDensity = "balanced";
  const sections = Array.isArray(raw.sections) ? (raw.sections as RawRecord[]) : [];
  const sum = sections.reduce(
    (acc, s) => acc + (typeof s.rowSpanHint === "number" ? s.rowSpanHint : 0),
    0
  );
  plan.rowBudgetSum = sum > 0 ? Math.min(24, sum) : 24;
  raw.globalGridPlan = plan;
}

function normalizeThinkingTrace(raw: RawRecord): void {
  const tt = (
    raw.thinkingTrace && typeof raw.thinkingTrace === "object"
      ? { ...(raw.thinkingTrace as RawRecord) }
      : {}
  ) as RawRecord;

  if (!tt.realMessage) tt.realMessage = String(raw.title ?? "Infographic topic");
  if (!tt.coreInsight) tt.coreInsight = tt.realMessage;
  if (!tt.memorySentence) {
    tt.memorySentence = truncate(String(tt.realMessage), 120);
  } else {
    tt.memorySentence = truncate(String(tt.memorySentence), 120);
  }

  const primary = String(tt.primaryIntent ?? "inform");
  tt.primaryIntent = VALID_INTENTS.has(primary) ? primary : "inform";

  if (tt.secondaryIntent) {
    const secondary = String(tt.secondaryIntent);
    tt.secondaryIntent = VALID_INTENTS.has(secondary) ? secondary : undefined;
  }

  if (!tt.storyStructure || typeof tt.storyStructure !== "object") {
    tt.storyStructure = { primaryPattern: "statistical", hybridPatterns: [] };
  } else {
    const ss = tt.storyStructure as RawRecord;
    if (!ss.primaryPattern) ss.primaryPattern = "statistical";
  }

  raw.thinkingTrace = tt;
}

function normalizeNarrativeFlow(raw: RawRecord): void {
  const sections = Array.isArray(raw.sections) ? (raw.sections as RawRecord[]) : [];
  if (!Array.isArray(raw.narrativeFlow) || (raw.narrativeFlow as unknown[]).length === 0) {
    raw.narrativeFlow = sections.map((s, i) => ({
      order: i + 1,
      role: i === 0 ? "hook" : i === sections.length - 1 ? "closure" : "body",
      sectionId: String(s.id ?? `section-${i + 1}`),
    }));
  }
}

/**
 * Coerce common LLM handoff mistakes before Zod validation.
 */
export function normalizeStrategistHandoffInput(
  input: unknown,
  runContext?: ContentStrategistRunContext
): RawRecord {
  const raw =
    input !== null && typeof input === "object" && !Array.isArray(input)
      ? ({ ...(input as RawRecord) } as RawRecord)
      : ({} as RawRecord);

  raw.schemaVersion = 1;
  normalizeThinkingTrace(raw);

  let sections = Array.isArray(raw.sections)
    ? (raw.sections as RawRecord[]).map(normalizeSection)
    : [];
  sections = ensureFooterSection(sections);
  raw.sections = sections;

  normalizeGlobalGridPlan(raw);
  normalizeNarrativeFlow(raw);

  if (runContext) {
    applyRunContextDesignSystem(raw, runContext);
  }

  const lock = (raw.iconCollectionLock ?? {}) as RawRecord;
  if (!lock.prefix) lock.prefix = "material-symbols";
  if (!lock.rationale) lock.rationale = "Consistent icon set";
  raw.iconCollectionLock = lock;

  return raw;
}
