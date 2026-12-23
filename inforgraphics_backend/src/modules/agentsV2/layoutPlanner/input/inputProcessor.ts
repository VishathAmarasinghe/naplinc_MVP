import type { IntentRoute } from "../../shared/contracts/intentRoute.schema";
import type { SemanticLayoutSpec } from "../../shared/contracts/semanticLayoutSpec.schema";
import type { SemanticSection } from "../../shared/contracts/semanticLayoutSpec.schema";

export type LayoutPlannerInput = {
  semanticSpec: SemanticLayoutSpec;
  intentRoute: IntentRoute;
  sectionOrder: string[];
  sectionsById: Record<string, SemanticSection>;
};

export function processLayoutPlannerInput(
  semanticSpec: SemanticLayoutSpec,
  intentRoute: IntentRoute
): LayoutPlannerInput {
  const sectionOrder = semanticSpec.priorityOrder.filter((id) =>
    semanticSpec.sections.some((s) => s.id === id)
  );
  for (const section of semanticSpec.sections) {
    if (!sectionOrder.includes(section.id)) sectionOrder.push(section.id);
  }

  const sectionsById: Record<string, SemanticSection> = {};
  for (const section of semanticSpec.sections) {
    sectionsById[section.id] = section;
  }

  return {
    semanticSpec,
    intentRoute,
    sectionOrder,
    sectionsById,
  };
}
