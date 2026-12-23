import type { SemanticLayoutSpec } from "../../../shared/contracts/semanticLayoutSpec.schema";
import type { SectionDecisionDraft } from "../../schemas/spatialDecisionsDraft.schema";
import { normalizeRowBudget } from "./normalizeRowBudget";

export type RootZonePlacement = {
  sectionId: string;
  rowStart: number;
  rowSpan: number;
  rowEnd: number;
};

function resolveRowSpan(
  draft: SectionDecisionDraft | undefined,
  spec: SemanticLayoutSpec,
  sectionId: string
): number {
  if (draft?.rowSpanHint && draft.rowSpanHint >= 4 && draft.rowSpanHint <= 20) {
    return draft.rowSpanHint;
  }
  const specSection = spec.sections.find((s) => s.id === sectionId);
  if (specSection?.rowSpanHint) return specSection.rowSpanHint;
  return 8;
}

export function orderSectionIds(spec: SemanticLayoutSpec): string[] {
  const fromPriority = spec.priorityOrder.filter((id) =>
    spec.sections.some((s) => s.id === id)
  );
  const missing = spec.sections.map((s) => s.id).filter((id) => !fromPriority.includes(id));
  return [...fromPriority, ...missing];
}

export function planRootZones(
  spec: SemanticLayoutSpec,
  drafts: SectionDecisionDraft[]
): RootZonePlacement[] {
  const sectionOrder = orderSectionIds(spec);
  const draftById = new Map(drafts.map((d) => [d.sectionId, d]));

  const rowEntries = sectionOrder.map((sectionId, index) => ({
    sectionId,
    rowSpan: resolveRowSpan(draftById.get(sectionId), spec, sectionId),
    index,
  }));

  const normalized = normalizeRowBudget(
    rowEntries.map(({ sectionId, rowSpan }) => ({ sectionId, rowSpan })),
    sectionOrder.length
  );
  let cursor = 1;
  return normalized.map((entry) => {
    const rowStart = cursor;
    const rowSpan = entry.rowSpan;
    cursor += rowSpan;
    return {
      sectionId: entry.sectionId,
      rowStart,
      rowSpan,
      rowEnd: rowStart + rowSpan - 1,
    };
  });
}
