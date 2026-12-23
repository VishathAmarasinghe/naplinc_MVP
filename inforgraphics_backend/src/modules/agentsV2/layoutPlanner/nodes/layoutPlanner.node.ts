import type { PipelineGraphConfig, PipelineStateType } from "../../shared/state/pipelineState";
import { processLayoutPlannerInput } from "../input/inputProcessor";
import { generateSpatialBlueprint } from "../lib/blueprintGenerator";
import { runSpatialReasoningEngine } from "../agent/runSpatialReasoningEngine";
import {
  createLayoutPlannerToolContext,
  type LayoutPlannerToolContext,
} from "../agent/layoutPlannerToolContext";

export async function layoutPlannerNode(
  state: PipelineStateType,
  config?: { configurable?: PipelineGraphConfig & { layoutPlannerEmit?: LayoutPlannerToolContext["emit"] } }
): Promise<Partial<PipelineStateType>> {
  const spec = state.semanticSpec;
  const route = state.intentRoute;

  if (!spec || !route) {
    return {
      error: state.error ?? "Missing semantic spec or intent route for layout planner.",
      completedSteps: [...state.completedSteps, "layoutPlanner:skipped"],
    };
  }

  const emit =
    config?.configurable?.layoutPlannerEmit ??
    (() => {});

  const llmDraft = await runSpatialReasoningEngine({
    requestId: state.requestId,
    semanticSpec: spec,
    intentRoute: route,
    emit,
  });

  const input = processLayoutPlannerInput(spec, route);
  const blueprint = generateSpatialBlueprint(input, {
    llmDraft,
    plannedBy: llmDraft ? "llm" : "deterministic_fallback",
  });

  emit({ type: "layout.plan.ready", blueprint });

  return {
    layoutPlan: blueprint,
    completedSteps: [...state.completedSteps, "layoutPlanner"],
  };
}

export { createLayoutPlannerToolContext };
