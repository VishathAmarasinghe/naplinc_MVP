import type { StrategistHandoff } from "../../contentStrategist/types";
import { orderedHandoffSections } from "./compileHandoffToLayout";

export type LlmLayoutPartKind = "nested_section" | "root_section";

export type LlmLayoutPart = {
  partId: string;
  kind: LlmLayoutPartKind;
  sectionId: string;
  nestedSectionId?: string;
  parentSectionId?: string;
  label: string;
  rowStart: number;
  rowSpan: number;
  parentRowSpan?: number;
};

export type StepwiseUnitKind = "scaffold" | "section" | "nested" | "card";

export type StepwiseBuildUnit = {
  id: string;
  kind: StepwiseUnitKind;
  sectionId: string;
  parentSectionId?: string;
  label: string;
};

/** Informational units for SSE (nested/card hints before each LLM part). */
export function planStepwiseUnits(handoff: StrategistHandoff): StepwiseBuildUnit[] {
  const units: StepwiseBuildUnit[] = [
    {
      id: "scaffold",
      kind: "scaffold",
      sectionId: "root",
      label: "Canvas scaffold (12×24 root stack)",
    },
  ];

  for (const section of orderedHandoffSections(handoff)) {
    for (const nested of section.nestedSections ?? []) {
      for (const block of nested.blocks) {
        if (block.blockType === "kpi_block") {
          units.push({
            id: `card:${block.blockId}`,
            kind: "card",
            sectionId: section.id,
            parentSectionId: nested.id,
            label: `KPI card ${block.blockId}`,
          });
        }
      }
      units.push({
        id: `nested:${nested.id}`,
        kind: "nested",
        sectionId: section.id,
        parentSectionId: section.id,
        label: `Nested section ${nested.id}`,
      });
    }

    units.push({
      id: `section:${section.id}`,
      kind: "section",
      sectionId: section.id,
      label: `Top-level section ${section.id}`,
    });
  }

  return units;
}

/**
 * LLM build order: nested sections first (leaf context), then each top-level section.
 * Row starts follow handoff row budgets on the root stack.
 */
export function planLlmLayoutParts(handoff: StrategistHandoff): LlmLayoutPart[] {
  const parts: LlmLayoutPart[] = [];
  let cursor = 1;

  for (const section of orderedHandoffSections(handoff)) {
    const sectionRowStart = cursor;
    const sectionRowSpan = section.rowSpanHint;

    for (const nested of section.nestedSections ?? []) {
      parts.push({
        partId: `nested:${nested.id}`,
        kind: "nested_section",
        sectionId: section.id,
        nestedSectionId: nested.id,
        parentSectionId: section.id,
        label: `Nested section ${nested.id} (rows 1–${nested.rowSpanHint} inside parent subgrid)`,
        rowStart: Math.max(1, sectionRowSpan - nested.rowSpanHint),
        rowSpan: nested.rowSpanHint,
        parentRowSpan: sectionRowSpan,
      });
    }

    parts.push({
      partId: `section:${section.id}`,
      kind: "root_section",
      sectionId: section.id,
      label: `Top-level section ${section.id} (root rows ${sectionRowStart}–${sectionRowStart + sectionRowSpan - 1})`,
      rowStart: sectionRowStart,
      rowSpan: sectionRowSpan,
      parentRowSpan: sectionRowSpan,
    });

    cursor += sectionRowSpan;
  }

  return parts;
}

export function findHandoffSection(
  handoff: StrategistHandoff,
  sectionId: string
): StrategistHandoff["sections"][number] | undefined {
  return handoff.sections.find((s) => s.id === sectionId);
}

export function findHandoffNested(
  section: StrategistHandoff["sections"][number],
  nestedId: string
): NonNullable<StrategistHandoff["sections"][number]["nestedSections"]>[number] | undefined {
  return section.nestedSections?.find((n: { id: string }) => n.id === nestedId);
}
