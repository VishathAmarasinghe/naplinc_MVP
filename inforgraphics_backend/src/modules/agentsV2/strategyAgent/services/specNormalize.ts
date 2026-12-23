import type { IntentRoute } from "../../shared/contracts/intentRoute.schema";
import type { StrategyToolContext } from "../strategyToolContext";
import type {
  PartialSection,
  SemanticSection,
} from "../../shared/contracts/semanticLayoutSpec.schema";

function mapNarrativeRole(role: string): SemanticSection["narrativeRole"] {
  if (role === "hook") return "hook";
  if (role === "closure") return "closure";
  if (role === "insight") return "insight";
  return "proof";
}

export function normalizeBlock(
  raw: Record<string, unknown>
): SemanticSection["blocks"][number] | null {
  const type = String(raw.type ?? raw.blockType ?? "").toLowerCase();
  if (type === "text" || type === "text_block" || type === "header_block") {
    return {
      type: "text",
      role: (raw.role ?? raw.textRole ?? "body") as "title",
      content: String(raw.content ?? ""),
      blockPurpose: raw.blockPurpose ? String(raw.blockPurpose) : undefined,
    };
  }
  if (type === "kpi" || type === "kpi_block") {
    const content = raw.content;
    if (content && typeof content === "object" && "value" in content) {
      const c = content as { value: string; label: string };
      return {
        type: "kpi",
        value: String(c.value).slice(0, 8),
        label: String(c.label).slice(0, 28),
        iconKey: raw.iconKey ? String(raw.iconKey) : undefined,
        blockPurpose: raw.blockPurpose ? String(raw.blockPurpose) : undefined,
      };
    }
    return {
      type: "kpi",
      value: String(raw.value ?? "").slice(0, 8),
      label: String(raw.label ?? "").slice(0, 28),
      iconKey: raw.iconKey ? String(raw.iconKey) : undefined,
      blockPurpose: raw.blockPurpose ? String(raw.blockPurpose) : undefined,
    };
  }
  if (type === "feature" || type === "feature_block") {
    return {
      type: "feature",
      content: String(raw.content ?? ""),
      iconKey: raw.iconKey ? String(raw.iconKey) : undefined,
      iconQuery: raw.iconQuery ? String(raw.iconQuery) : undefined,
      blockPurpose: raw.blockPurpose ? String(raw.blockPurpose) : undefined,
    };
  }
  if (type === "list_item") {
    return {
      type: "list_item",
      content: String(raw.content ?? ""),
      blockPurpose: raw.blockPurpose ? String(raw.blockPurpose) : undefined,
    };
  }
  return null;
}

export function normalizeSectionFromDraft(draft: PartialSection): SemanticSection {
  const blocksRaw = Array.isArray(draft.blocks) ? draft.blocks : [];
  const blocks = blocksRaw
    .map((b) => normalizeBlock(b as Record<string, unknown>))
    .filter(Boolean) as SemanticSection["blocks"];

  return {
    id: draft.id,
    purpose: String(draft.purpose ?? "Section purpose"),
    narrativeRole: mapNarrativeRole(String(draft.narrativeRole ?? "proof")),
    rowSpanHint: Number(draft.rowSpanHint ?? 8),
    blocks,
    notesForAgent2: draft.notesForAgent2 ? String(draft.notesForAgent2) : undefined,
  };
}

function normalizeSectionRecord(sec: Record<string, unknown>): SemanticSection {
  const blocksRaw = Array.isArray(sec.blocks) ? sec.blocks : [];
  const blocks = blocksRaw
    .map((b) => normalizeBlock(b as Record<string, unknown>))
    .filter(Boolean) as SemanticSection["blocks"];

  return {
    id: String(sec.id ?? "section"),
    purpose: String(sec.purpose ?? sec.sectionPurpose ?? "Section purpose"),
    narrativeRole: mapNarrativeRole(String(sec.narrativeRole ?? "proof")),
    rowSpanHint: Number(sec.rowSpanHint ?? 8),
    blocks,
    notesForAgent2: sec.notesForAgent2 ? String(sec.notesForAgent2) : undefined,
  };
}

function mergeSectionWithDraft(
  finalizeSection: SemanticSection,
  draft?: PartialSection
): SemanticSection {
  if (!draft) return finalizeSection;

  const draftSection = normalizeSectionFromDraft(draft);
  const useDraftBlocks =
    draftSection.blocks.length > finalizeSection.blocks.length ||
    finalizeSection.blocks.length === 0;

  return {
    id: finalizeSection.id || draftSection.id,
    purpose: finalizeSection.purpose || draftSection.purpose,
    narrativeRole: finalizeSection.narrativeRole || draftSection.narrativeRole,
    rowSpanHint: finalizeSection.rowSpanHint || draftSection.rowSpanHint,
    blocks: useDraftBlocks ? draftSection.blocks : finalizeSection.blocks,
    notesForAgent2:
      finalizeSection.notesForAgent2 ?? draftSection.notesForAgent2,
  };
}

/**
 * Merge streamed emit_section_draft sections into a normalized spec payload.
 * Draft blocks win when finalize sections are empty or have fewer blocks.
 */
export function mergeDraftSectionsIntoNormalized(
  normalized: Record<string, unknown>,
  ctx: StrategyToolContext
): Record<string, unknown> {
  const drafts = ctx.draftSections;
  const draftIds = Object.keys(drafts);
  if (draftIds.length === 0) return normalized;

  const finalizeSections = Array.isArray(normalized.sections)
    ? (normalized.sections as SemanticSection[])
    : [];

  const byId = new Map<string, SemanticSection>();
  for (const sec of finalizeSections) {
    byId.set(sec.id, sec);
  }

  const priorityOrder = Array.isArray(normalized.priorityOrder)
    ? (normalized.priorityOrder as string[]).map(String)
    : [];

  const orderedIds: string[] = [];
  for (const id of priorityOrder) {
    if (drafts[id] || byId.has(id)) orderedIds.push(id);
  }
  for (const id of draftIds) {
    if (!orderedIds.includes(id)) orderedIds.push(id);
  }
  for (const sec of finalizeSections) {
    if (!orderedIds.includes(sec.id)) orderedIds.push(sec.id);
  }

  const mergedSections: SemanticSection[] = orderedIds.map((id) => {
    const fromFinalize = byId.get(id);
    const draft = drafts[id];
    if (fromFinalize) {
      return mergeSectionWithDraft(fromFinalize, draft);
    }
    if (draft) return normalizeSectionFromDraft(draft);
    return {
      id,
      purpose: "Section purpose",
      narrativeRole: "proof",
      rowSpanHint: 8,
      blocks: [],
    };
  });

  const icons =
    normalized.icons && typeof normalized.icons === "object"
      ? { ...(normalized.icons as Record<string, unknown>) }
      : {};

  return {
    ...normalized,
    priorityOrder: orderedIds,
    sections: mergedSections,
    icons,
  };
}

export function normalizeSemanticSpecInput(
  raw: Record<string, unknown>,
  ctx: StrategyToolContext
): Record<string, unknown> {
  const route = ctx.intentRoute;
  const sectionsRaw = Array.isArray(raw.sections) ? raw.sections : [];

  const sections = sectionsRaw.map((sec) =>
    normalizeSectionRecord(sec as Record<string, unknown>)
  );

  const designRaw = (raw.designIntent ?? {}) as Record<string, unknown>;
  const colorPresetId =
    ctx.selectedColorPresetId ??
    (designRaw.colorPresetId ? String(designRaw.colorPresetId) : undefined) ??
    route?.suggestedColorPresetId;
  const fontComboId =
    ctx.selectedFontComboId ??
    (designRaw.fontComboId ? String(designRaw.fontComboId) : undefined) ??
    route?.suggestedFontComboId;

  const base = {
    version: 2,
    archetypeId: raw.archetypeId ?? route?.archetypeId ?? "announcement_stats",
    memorySentence: String(
      raw.memorySentence ?? ctx.userBrief.topic.slice(0, 120)
    ),
    coreInsight: raw.coreInsight ? String(raw.coreInsight) : route?.guidance,
    priorityOrder: Array.isArray(raw.priorityOrder)
      ? raw.priorityOrder.map(String)
      : sections.map((s) => s.id),
    sections,
    designIntent: {
      paletteCategory: String(
        designRaw.paletteCategory ?? route?.paletteCategory ?? "corporate"
      ),
      fontCategory: String(designRaw.fontCategory ?? route?.fontCategory ?? "modern"),
      colorPresetId,
      fontComboId,
      iconTheme: "material-symbols",
    },
    icons: raw.icons && typeof raw.icons === "object" ? raw.icons : {},
    meta: {
      canvasPreset: ctx.userBrief.canvasPreset ?? "linkedin_1_1",
      routeGuidance: route?.guidance,
      chatSummary: raw.chatSummary
        ? String(raw.chatSummary)
        : (raw.meta as Record<string, unknown> | undefined)?.chatSummary
          ? String((raw.meta as Record<string, unknown>).chatSummary)
          : undefined,
    },
  };

  return mergeDraftSectionsIntoNormalized(base, ctx);
}
