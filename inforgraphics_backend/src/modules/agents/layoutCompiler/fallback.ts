import type { StrategistHandoff } from "../contentStrategist/types";
import { compileHandoffToLayoutDocument } from "./lib/compileHandoffToLayout";
import { layoutDocumentSchema } from "./schemas/layoutDocument.schema";
import type { LayoutDocument } from "./types";

export type FallbackLayoutResult = {
  layoutDocument: LayoutDocument;
  chatSummary: string;
};

/**
 * Deterministic layout when OPENAI_API_KEY is missing or the agent fails.
 */
export function buildFallbackLayoutDocument(handoff: StrategistHandoff): FallbackLayoutResult {
  const layoutDocument = compileHandoffToLayoutDocument(handoff);
  const parsed = layoutDocumentSchema.parse(layoutDocument);
  const sectionIds = handoff.sections.map((s) => s.id).join(", ");
  return {
    layoutDocument: parsed as LayoutDocument,
    chatSummary: `Compiled "${handoff.title}" deterministically (${sectionIds}) using icon prefix ${handoff.iconCollectionLock.prefix}. Grid sections follow handoff row budgets.`,
  };
}
