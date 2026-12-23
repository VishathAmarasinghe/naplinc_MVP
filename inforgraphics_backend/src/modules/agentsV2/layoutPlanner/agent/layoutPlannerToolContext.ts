import type { IntentRoute } from "../../shared/contracts/intentRoute.schema";
import type { SemanticLayoutSpec } from "../../shared/contracts/semanticLayoutSpec.schema";
import type { SpatialDecisionsDraft } from "../schemas/spatialDecisionsDraft.schema";

export type LayoutPlannerStreamEmitPayload =
  | { type: "layout.zone.draft"; sectionId: string; zone: Record<string, unknown> }
  | { type: "layout.plan.ready"; blueprint: unknown };

export type LayoutPlannerToolContext = {
  requestId: string;
  semanticSpec: SemanticLayoutSpec;
  intentRoute: IntentRoute;
  finalizedDraft: SpatialDecisionsDraft | null;
  finalizeAttempts: number;
  emit: (event: LayoutPlannerStreamEmitPayload) => void;
};

export const MAX_LAYOUT_PLANNER_FINALIZE_ATTEMPTS = 3;

export function createLayoutPlannerToolContext(params: {
  requestId: string;
  semanticSpec: SemanticLayoutSpec;
  intentRoute: IntentRoute;
  emit: LayoutPlannerToolContext["emit"];
}): LayoutPlannerToolContext {
  return {
    requestId: params.requestId,
    semanticSpec: params.semanticSpec,
    intentRoute: params.intentRoute,
    finalizedDraft: null,
    finalizeAttempts: 0,
    emit: params.emit,
  };
}

export type LayoutPlannerAgentDeps = {
  toolContext: LayoutPlannerToolContext;
};

export function createLayoutPlannerAgentDeps(
  toolContext: LayoutPlannerToolContext
): LayoutPlannerAgentDeps {
  return { toolContext };
}
