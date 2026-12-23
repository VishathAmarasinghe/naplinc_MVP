import type { SemanticLayoutSpec } from "../../shared/contracts/semanticLayoutSpec.schema";
import type { SpatialDecisionsDraft } from "../schemas/spatialDecisionsDraft.schema";
import { mergeWithSpecSections } from "./ruleEngine/mergeWithBlueprint";

export function buildFallbackSpatialDecisions(
  spec: SemanticLayoutSpec
): SpatialDecisionsDraft {
  const sections = mergeWithSpecSections(spec, undefined);
  return {
    flow: {
      scanPattern: "top-down",
      steps: sections.map((s) => s.sectionId),
    },
    sections,
  };
}
