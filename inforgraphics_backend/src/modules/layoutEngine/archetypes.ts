import type { ContentBlock, ContentSection } from "../../types/legacyContentPlan";
import type { CompiledNode } from "../../types/layoutTree";
import { scaleFontSize, truncateText } from "./typography";

type Rect = { x: number; y: number; width: number; height: number };

type Slot = {
  blockKind: string;
  role: string;
  colStart: number;
  colSpan: number;
  rowStart: number;
  rowSpan: number;
  maxChars?: number;
};

const SECTION_ROW_WEIGHTS: Record<string, number> = {
  hero: 7,
  comparison: 8,
  feature_grid: 6,
  stats: 5,
  cta: 3,
  footer: 3,
};

const ARCHETYPE_SLOTS: Record<string, Slot[]> = {
  hero: [
    { blockKind: "title", role: "title", colStart: 1, colSpan: 12, rowStart: 1, rowSpan: 3, maxChars: 80 },
    { blockKind: "subtitle", role: "subtitle", colStart: 1, colSpan: 12, rowStart: 4, rowSpan: 2, maxChars: 120 },
    { blockKind: "body", role: "body", colStart: 1, colSpan: 12, rowStart: 6, rowSpan: 3, maxChars: 200 },
  ],
  comparison: [
    { blockKind: "comparison_left_title", role: "title", colStart: 1, colSpan: 5, rowStart: 1, rowSpan: 2 },
    { blockKind: "comparison_right_title", role: "title", colStart: 8, colSpan: 5, rowStart: 1, rowSpan: 2 },
    { blockKind: "comparison_left_body", role: "body", colStart: 1, colSpan: 5, rowStart: 3, rowSpan: 4 },
    { blockKind: "comparison_right_body", role: "body", colStart: 8, colSpan: 5, rowStart: 3, rowSpan: 4 },
  ],
  feature_grid: [
    { blockKind: "icon_label", role: "icon_label", colStart: 1, colSpan: 4, rowStart: 1, rowSpan: 2 },
    { blockKind: "icon_label", role: "icon_label", colStart: 5, colSpan: 4, rowStart: 1, rowSpan: 2 },
    { blockKind: "icon_label", role: "icon_label", colStart: 9, colSpan: 4, rowStart: 1, rowSpan: 2 },
    { blockKind: "bullet", role: "bullet", colStart: 1, colSpan: 12, rowStart: 3, rowSpan: 4 },
  ],
  stats: [
    { blockKind: "stat", role: "stat", colStart: 1, colSpan: 4, rowStart: 1, rowSpan: 3 },
    { blockKind: "stat_label", role: "stat_label", colStart: 1, colSpan: 4, rowStart: 4, rowSpan: 1 },
    { blockKind: "stat", role: "stat", colStart: 5, colSpan: 4, rowStart: 1, rowSpan: 3 },
    { blockKind: "stat_label", role: "stat_label", colStart: 5, colSpan: 4, rowStart: 4, rowSpan: 1 },
    { blockKind: "stat", role: "stat", colStart: 9, colSpan: 4, rowStart: 1, rowSpan: 3 },
    { blockKind: "stat_label", role: "stat_label", colStart: 9, colSpan: 4, rowStart: 4, rowSpan: 1 },
  ],
  footer: [
    { blockKind: "body", role: "body", colStart: 1, colSpan: 12, rowStart: 1, rowSpan: 2, maxChars: 160 },
    { blockKind: "subtitle", role: "subtitle", colStart: 1, colSpan: 12, rowStart: 3, rowSpan: 1, maxChars: 80 },
  ],
  cta: [
    { blockKind: "title", role: "title", colStart: 1, colSpan: 12, rowStart: 1, rowSpan: 2 },
    { blockKind: "body", role: "body", colStart: 1, colSpan: 12, rowStart: 3, rowSpan: 2 },
  ],
};

function findBlock(section: ContentSection, kind: string, index = 0): ContentBlock | undefined {
  const matches = section.blocks.filter((b) => b.kind === kind);
  return matches[index];
}

function gridToRect(
  area: Rect,
  cols: number,
  rows: number,
  slot: Slot
): Rect {
  const colW = area.width / cols;
  const rowH = area.height / rows;
  return {
    x: area.x + (slot.colStart - 1) * colW,
    y: area.y + (slot.rowStart - 1) * rowH,
    width: colW * slot.colSpan,
    height: rowH * slot.rowSpan,
  };
}

export function getSectionRowWeight(type: string): number {
  return SECTION_ROW_WEIGHTS[type] ?? 4;
}

export function renderSectionArchetype(
  section: ContentSection,
  area: Rect,
  warnings: string[]
): CompiledNode[] {
  const slots = ARCHETYPE_SLOTS[section.type] ?? ARCHETYPE_SLOTS.footer;
  const subCols = 12;
  const subRows = 6;
  const nodes: CompiledNode[] = [];
  const kindCounters: Record<string, number> = {};

  for (const slot of slots) {
    const idx = kindCounters[slot.blockKind] ?? 0;
    kindCounters[slot.blockKind] = idx + 1;
    const block = findBlock(section, slot.blockKind, idx);
    if (!block) continue;

    const rect = gridToRect(area, subCols, subRows, slot);
    const maxChars = slot.maxChars ?? 200;
    const { text, truncated } = truncateText(block.text, maxChars);
    if (truncated) {
      warnings.push(`Truncated ${block.kind} in section ${section.id}`);
    }

    const fontSize = scaleFontSize(text, slot.role, rect.width, rect.height);

    nodes.push({
      id: `${section.id}-${block.id}`,
      sectionId: section.id,
      blockId: block.id,
      kind: "text",
      bbox: rect,
      styles: {
        fontSize,
        fontWeight: slot.role === "title" || slot.role === "stat" ? 700 : 400,
        textAlign: "left",
        color: "#1a1a2e",
        lineHeight: 1.25,
      },
      renderPayload: { text, role: slot.role },
    });
  }

  nodes.push({
    id: `${section.id}-container`,
    sectionId: section.id,
    kind: "container",
    bbox: area,
    styles: {
      backgroundColor: "rgba(96, 68, 210, 0.06)",
      borderRadius: 12,
      border: "1px solid rgba(96, 68, 210, 0.15)",
    },
    renderPayload: {},
  });

  return nodes;
}
