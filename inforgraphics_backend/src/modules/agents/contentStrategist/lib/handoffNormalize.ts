import { detectStoryArchetype, primaryPatternForArchetype } from "./briefRouter";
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

function blockContentLabel(content: unknown): string {
  if (typeof content === "string") return content.slice(0, 40);
  if (content && typeof content === "object" && !Array.isArray(content)) {
    const o = content as RawRecord;
    const value = String(o.value ?? "");
    const label = String(o.label ?? "");
    return `${value} ${label}`.trim().slice(0, 40);
  }
  return "";
}

function defaultBlockPurpose(block: RawRecord, section: RawRecord): string {
  if (typeof block.blockPurpose === "string" && block.blockPurpose.trim()) {
    return block.blockPurpose.trim();
  }

  const role = String(block.textRole ?? "");
  const snippet = blockContentLabel(block.content);

  if (isKpiLikeBlock(block)) {
    return snippet
      ? `Proof metric: ${snippet} — supports the memory sentence.`
      : "Proof metric supporting the core claim.";
  }

  if (role === "title") {
    return "Primary hook: stop the scroll with the headline promise.";
  }
  if (role === "subtitle") {
    return "Context line: clarify the headline without adding a second story.";
  }
  if (role === "body") {
    const sectionKey = String(section.sectionKey ?? section.id ?? "");
    if (sectionKey === "footer") {
      return "Closure: resolve the story without competing with hero proof.";
    }
    return snippet
      ? `Supporting copy: ${snippet}`
      : "Supporting explanation for this section.";
  }

  return snippet ? `Communicate: ${snippet}` : "One idea per block.";
}

function defaultBlockNotes(block: RawRecord): string | undefined {
  if (typeof block.notesForAgent2 === "string" && block.notesForAgent2.trim()) {
    return block.notesForAgent2.trim();
  }
  if (!isKpiLikeBlock(block)) return undefined;
  return "Stat card: icon top, value center, label bottom; equal width with siblings.";
}

function enrichBlock(block: RawRecord, section: RawRecord): RawRecord {
  const normalized = normalizeBlock(block);
  const out: RawRecord = {
    ...normalized,
    blockPurpose: defaultBlockPurpose(normalized, section),
  };
  const notes = defaultBlockNotes(normalized);
  if (notes) out.notesForAgent2 = notes;
  if (isKpiLikeBlock(normalized) && out.supportsMemorySentence === undefined) {
    out.supportsMemorySentence = normalized.blockId === "stat-1";
  }
  return out;
}

function defaultSectionPurpose(section: RawRecord): string {
  if (typeof section.sectionPurpose === "string" && section.sectionPurpose.trim()) {
    return section.sectionPurpose.trim();
  }

  const id = String(section.id ?? "");
  const key = String(section.sectionKey ?? "");
  if (id === "hero-stats" || key === "stats") {
    return "Proof band: three KPIs that validate the memory sentence.";
  }
  if (id === "hero" || key === "hero") {
    return "Hook zone: deliver the memory sentence and immediate proof.";
  }
  if (id === "footer" || key === "footer") {
    return "Closure zone: reinforce takeaway without visual competition.";
  }
  return `Section ${id}: communicate one narrative beat.`;
}

function defaultRowBudgetRationale(section: RawRecord): string {
  if (
    typeof section.rowBudgetRationale === "string" &&
    section.rowBudgetRationale.trim()
  ) {
    return section.rowBudgetRationale.trim();
  }

  const rows = typeof section.rowSpanHint === "number" ? section.rowSpanHint : 10;
  const id = String(section.id ?? "");
  const key = String(section.sectionKey ?? "");

  if (id === "hero-stats" || key === "stats") {
    return `${rows} rows: single horizontal stat row inside hero (icon/value/label per card).`;
  }
  if (id === "hero" || key === "hero") {
    return `${rows} rows: title band + subtitle band + nested stats (approx 6+4+4).`;
  }
  if (id === "footer" || key === "footer") {
    return `${rows} rows: breathing room + justified body for calm closure.`;
  }
  return `${rows} rows allocated for ${id} content density.`;
}

function defaultSectionNotes(section: RawRecord): string {
  if (typeof section.notesForAgent2 === "string" && section.notesForAgent2.trim()) {
    return section.notesForAgent2.trim();
  }

  const id = String(section.id ?? "");
  const key = String(section.sectionKey ?? "");
  const layout = String(section.layoutPatternId ?? "");

  if (id === "hero-stats" || key === "stats") {
    return "Place three equal stat cards in one row at the bottom of hero; do not compete with title.";
  }
  if (id === "hero" || key === "hero") {
    return "Center title/subtitle in upper hero; nest stats at bottom third. Eye enters at title, then subtitle, then KPIs.";
  }
  if (id === "footer" || key === "footer") {
    return "Lower canvas: body text centered or justified; no icons; quiet visual weight.";
  }
  return `Follow layoutPatternId "${layout}"; respect rowSpanHint without grid coordinates.`;
}

function defaultNarrativeRole(section: RawRecord, index: number, total: number): string {
  if (typeof section.narrativeRole === "string" && section.narrativeRole.trim()) {
    return section.narrativeRole.trim();
  }
  const id = String(section.id ?? "");
  const key = String(section.sectionKey ?? "");
  if (id === "hero-stats" || key === "stats") return "proof";
  if (id === "hero" || key === "hero") return "hook";
  if (id === "footer" || key === "footer") return "closure";
  if (index === 0) return "hook";
  if (index === total - 1) return "closure";
  return "body";
}

function enrichSection(section: RawRecord, index = 0, total = 1): RawRecord {
  const normalized = normalizeSection(section);
  const nestedSections = Array.isArray(normalized.nestedSections)
    ? (normalized.nestedSections as RawRecord[]).map((n, i, arr) =>
        enrichSection(n, i, arr.length)
      )
    : undefined;

  const blocks = Array.isArray(normalized.blocks)
    ? (normalized.blocks as RawRecord[]).map((b) => enrichBlock(b, normalized))
    : [];

  return {
    ...normalized,
    narrativeRole: defaultNarrativeRole(normalized, index, total),
    sectionPurpose: defaultSectionPurpose(normalized),
    rowBudgetRationale: defaultRowBudgetRationale(normalized),
    notesForAgent2: defaultSectionNotes(normalized),
    blocks,
    nestedSections,
  };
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
    const isStatsNested =
      section.sectionKey === "stats" ||
      section.id === "hero-stats" ||
      section.sectionType === "stats";
    if (!isStatsNested) {
      textBlocks.push({
        blockId: `${String(section.id ?? "section")}-title`,
        blockType: "header_block",
        priority: "L1",
        textRole: "title",
        content: "Overview",
      });
    }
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

function applyBriefRouteMetadata(
  raw: RawRecord,
  runContext: ContentStrategistRunContext
): void {
  const brief = runContext.userBrief;
  if (!brief) return;

  const tt = (raw.thinkingTrace ?? {}) as RawRecord;
  const ss = (tt.storyStructure ?? {}) as RawRecord;
  const routingProfile = detectStoryArchetype(brief);
  ss.archetypeId = routingProfile;
  if (!ss.primaryPattern) {
    ss.primaryPattern = primaryPatternForArchetype(routingProfile);
  }
  tt.storyStructure = ss;
  raw.thinkingTrace = tt;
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

function buildDesignDecisions(raw: RawRecord): RawRecord {
  const tt = (raw.thinkingTrace ?? {}) as RawRecord;
  const ds = (raw.designSystem ?? {}) as RawRecord;
  const lock = (raw.iconCollectionLock ?? {}) as RawRecord;
  const ss = (tt.storyStructure ?? {}) as RawRecord;
  const existing =
    (raw.compilerGuidance as RawRecord | undefined)?.designDecisions ??
  tt.designDecisions;

  if (existing && typeof existing === "object") {
    const e = existing as RawRecord;
    return {
      palette: String(e.palette ?? ds.emotionRationale ?? "Palette supports trust and clarity."),
      fonts: String(e.fonts ?? `Font pair: ${ds.fontComboLabel ?? ds.fontComboId ?? "catalog combo"}.`),
      iconCollection: String(
        e.iconCollection ?? lock.rationale ?? "Single icon collection for visual consistency."
      ),
      layoutStory: String(
        e.layoutStory ??
          `Story pattern: ${ss.primaryPattern ?? "statistical"} with ${Array.isArray(raw.sections) ? (raw.sections as unknown[]).length : 0} top-level sections.`
      ),
    };
  }

  return {
    palette: String(
      ds.emotionRationale ?? "Professional palette aligned with B2B LinkedIn scanning."
    ),
    fonts: String(
      `Headline/body pairing (${ds.fontComboLabel ?? ds.fontComboId ?? "catalog"}) for hierarchy and readability.`
    ),
    iconCollection: String(
      lock.rationale ?? "One icon prefix keeps stroke weight and style consistent."
    ),
    layoutStory: String(
      `Primary pattern "${ss.primaryPattern ?? "statistical"}": hero hook + proof stats + footer closure.`
    ),
  };
}

function normalizeCompilerGuidance(raw: RawRecord): void {
  const tt = (
    raw.thinkingTrace && typeof raw.thinkingTrace === "object"
      ? { ...(raw.thinkingTrace as RawRecord) }
      : {}
  ) as RawRecord;

  const existing = (raw.compilerGuidance ?? {}) as RawRecord;
  const designDecisions = buildDesignDecisions(raw);

  const memorySentenceRole = String(
    existing.memorySentenceRole ??
      tt.memorySentenceRole ??
      `Viewer must remember: "${tt.memorySentence ?? tt.realMessage ?? raw.title ?? "core takeaway"}" within 3 seconds.`
  );

  const eyeFlow = String(
    existing.eyeFlow ??
      tt.eyeFlow ??
      "hook (hero title) → context (subtitle) → proof (hero-stats KPIs) → closure (footer body)"
  );

  raw.compilerGuidance = {
    memorySentenceRole,
    eyeFlow,
    designDecisions,
  };

  tt.memorySentenceRole = memorySentenceRole;
  tt.eyeFlow = eyeFlow;
  tt.designDecisions = designDecisions;
  raw.thinkingTrace = tt;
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
  sections = sections.map((s, i, arr) => enrichSection(s, i, arr.length));
  raw.sections = sections;

  normalizeGlobalGridPlan(raw);
  normalizeNarrativeFlow(raw);
  normalizeCompilerGuidance(raw);

  if (runContext) {
    applyRunContextDesignSystem(raw, runContext);
    applyBriefRouteMetadata(raw, runContext);
  }

  const lock = (raw.iconCollectionLock ?? {}) as RawRecord;
  if (!lock.prefix) lock.prefix = "material-symbols";
  if (!lock.rationale) lock.rationale = "Consistent icon set";
  raw.iconCollectionLock = lock;

  return raw;
}
