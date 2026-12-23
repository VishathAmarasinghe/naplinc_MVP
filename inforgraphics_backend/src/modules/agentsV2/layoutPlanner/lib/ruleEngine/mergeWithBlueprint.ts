import type { SemanticLayoutSpec } from "../../../shared/contracts/semanticLayoutSpec.schema";
import type { SectionDecisionDraft } from "../../schemas/spatialDecisionsDraft.schema";
import {
  clampLayoutPatternId,
  defaultVisualWeight,
  inferLayoutPatternId,
  inferNestedZonesFromBlocks,
} from "../inferFromSpec";

export function mergeWithSpecSections(
  spec: SemanticLayoutSpec,
  llmSections: SectionDecisionDraft[] | undefined
): SectionDecisionDraft[] {
  const llmById = new Map((llmSections ?? []).map((s) => [s.sectionId, s]));
  const sectionOrder = spec.priorityOrder.filter((id) =>
    spec.sections.some((s) => s.id === id)
  );
  const missing = spec.sections.map((s) => s.id).filter((id) => !sectionOrder.includes(id));
  const orderedIds = [...sectionOrder, ...missing];

  return orderedIds.map((sectionId, index) => {
    const specSection = spec.sections.find((s) => s.id === sectionId)!;
    const llm = llmById.get(sectionId);
    const rowSpanHint = llm?.rowSpanHint ?? specSection.rowSpanHint ?? 8;
    const inferredPattern = inferLayoutPatternId(specSection);
    const layoutPatternId = clampLayoutPatternId(
      llm?.layoutPatternId ?? inferredPattern,
      inferredPattern
    );

    const nestedZones =
      llm?.nestedZones ??
      inferNestedZonesFromBlocks(specSection, rowSpanHint);

    return {
      sectionId,
      priority: llm?.priority ?? index + 1,
      visualWeight:
        llm?.visualWeight ?? defaultVisualWeight(specSection.narrativeRole),
      scanBehavior:
        llm?.scanBehavior ??
        (specSection.narrativeRole === "hook" ? "top-focus" : undefined),
      layoutPatternId,
      rowSpanHint,
      nestedZones,
    };
  });
}

/** @deprecated use mergeWithSpecSections */
export const mergeWithBlueprint = mergeWithSpecSections;
