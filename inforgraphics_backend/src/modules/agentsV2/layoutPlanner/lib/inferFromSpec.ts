import type { SemanticSection } from "../../shared/contracts/semanticLayoutSpec.schema";
import type { NestedZoneDraft } from "../schemas/spatialDecisionsDraft.schema";
import { ALLOWED_LAYOUT_PATTERNS } from "../schemas/spatialBlueprint.schema";
import { parseLayoutPatternIdFromNotes } from "../../strategyAgent/services/blueprintToSemanticSpec";

export function inferLayoutPatternId(section: SemanticSection): string {
  const fromBlueprint = parseLayoutPatternIdFromNotes(section.notesForAgent2);
  if (fromBlueprint) {
    return clampLayoutPatternId(fromBlueprint, fromBlueprint);
  }

  const blocks = section.blocks;
  const hasKpi = blocks.some((b) => b.type === "kpi");
  const hasFeature = blocks.some((b) => b.type === "feature");
  const hasList = blocks.some((b) => b.type === "list_item");
  const hasTitlePair =
    blocks.filter((b) => b.type === "text" && (b.role === "title" || b.role === "subtitle"))
      .length >= 2;

  if (hasKpi && hasTitlePair) return "hero_title_subtitle_stats";
  if (hasKpi) return "stats_row_cards";
  if (hasFeature) return "features_row_icons";
  if (hasList) return "syllabus_list";
  if (blocks.length >= 2 && blocks.every((b) => b.type === "text" && b.role === "title")) {
    return "comparison_two_column";
  }
  if (section.narrativeRole === "closure") return "footer_body";
  if (hasTitlePair || section.narrativeRole === "hook") return "hero_title_subtitle";
  return "footer_body";
}

export function clampLayoutPatternId(patternId: string, fallback: string): string {
  if (ALLOWED_LAYOUT_PATTERNS.includes(patternId as (typeof ALLOWED_LAYOUT_PATTERNS)[number])) {
    return patternId;
  }
  return fallback;
}

function pushBand(
  zones: NestedZoneDraft[],
  cursor: { value: number },
  parentRowSpan: number,
  band: Omit<NestedZoneDraft, "rowStart" | "rowSpan"> & { rowSpan?: number }
): void {
  const remaining = parentRowSpan - cursor.value + 1;
  if (remaining < 1) return;
  const rowSpan = Math.min(band.rowSpan ?? remaining, remaining);
  zones.push({
    id: band.id,
    purpose: band.purpose,
    rowStart: cursor.value,
    rowSpan,
    blockIds: band.blockIds,
  });
  cursor.value += rowSpan;
}

/** Block-driven nested bands for deterministic fallback when LLM omits nested zones. */
export function inferNestedZonesFromBlocks(
  section: SemanticSection,
  parentRowSpan: number
): NestedZoneDraft[] | undefined {
  const blocks = section.blocks;
  const zones: NestedZoneDraft[] = [];
  const cursor = { value: 1 };

  const titleBlock = blocks.find((b) => b.type === "text" && b.role === "title");
  const subtitleBlock = blocks.find((b) => b.type === "text" && b.role === "subtitle");
  const kpis = blocks.filter((b) => b.type === "kpi");

  if (kpis.length > 0) {
    const kpiSpan = Math.min(4, parentRowSpan);
    const kpiStart = Math.max(1, parentRowSpan - kpiSpan + 1);

    if (titleBlock) {
      const titleSpan = Math.min(3, Math.max(1, kpiStart - cursor.value));
      if (titleSpan >= 1) {
        pushBand(zones, cursor, parentRowSpan, {
          id: "headline-block",
          purpose: "primary-hook",
          rowSpan: titleSpan,
        });
      }
    }

    if (subtitleBlock && cursor.value < kpiStart) {
      const subtitleSpan = Math.min(2, kpiStart - cursor.value);
      if (subtitleSpan >= 1) {
        pushBand(zones, cursor, parentRowSpan, {
          id: "supporting-copy",
          purpose: "supporting-copy",
          rowSpan: subtitleSpan,
        });
      }
    }

    zones.push({
      id: "kpi-row",
      purpose: "proof-row",
      rowStart: kpiStart,
      rowSpan: kpiSpan,
      blockIds: kpis.map((_, i) => `kpi-${i + 1}`),
    });
    return zones;
  }

  if (titleBlock) {
    pushBand(zones, cursor, parentRowSpan, {
      id: "headline-block",
      purpose: "primary-hook",
      rowSpan: Math.min(4, parentRowSpan),
    });
  }

  if (subtitleBlock) {
    pushBand(zones, cursor, parentRowSpan, {
      id: "supporting-copy",
      purpose: "supporting-copy",
      rowSpan: 2,
    });
  }

  const features = blocks.filter((b) => b.type === "feature");
  if (features.length > 0 && zones.length === 0) {
    const span = Math.max(1, Math.floor(parentRowSpan / features.length));
    return features.map((_, i) => ({
      id: `feature-band-${i + 1}`,
      purpose: "feature-highlight",
      rowStart: 1 + i * span,
      rowSpan: span,
    }));
  }

  const listItems = blocks.filter((b) => b.type === "list_item");
  if (listItems.length > 0 && zones.length === 0) {
    const span = Math.max(1, Math.floor(parentRowSpan / listItems.length));
    return listItems.map((_, i) => ({
      id: `list-band-${i + 1}`,
      purpose: "list-item",
      rowStart: 1 + i * span,
      rowSpan: span,
    }));
  }

  const bodyBlock = blocks.find((b) => b.type === "text" && b.role === "body");
  if (bodyBlock && zones.length === 0) {
    zones.push({
      id: "body-block",
      purpose: "closure",
      rowStart: 2,
      rowSpan: Math.max(2, parentRowSpan - 2),
    });
  }

  return zones.length ? zones : undefined;
}

export function defaultVisualWeight(narrativeRole: string): "high" | "medium" | "low" {
  if (narrativeRole === "hook") return "high";
  if (narrativeRole === "closure") return "low";
  return "medium";
}
