import { routeBrief } from "../../intentRouter/briefRouter";
import { buildFallbackContentPlanForBrief } from "../../../agents/contentStrategist/fallback";
import type { PipelineStateType } from "../../shared/state/pipelineState";
import { createArtifactRecorder } from "../../shared/observability/artifactRecorder";
import { buildFallbackDesignBlueprint } from "../fallback/buildFallbackDesignBlueprint";
import { blueprintToSemanticSpec } from "../services/blueprintToSemanticSpec";

export async function fallbackSpecNode(
  state: PipelineStateType
): Promise<Partial<PipelineStateType>> {
  const artifacts = createArtifactRecorder();
  const brief = state.userBrief;
  const route = state.intentRoute ?? routeBrief(brief);
  const contentPlan =
    state.contentPlan ?? buildFallbackContentPlanForBrief(brief);
  const designBlueprint = buildFallbackDesignBlueprint(brief, route);
  const spec = blueprintToSemanticSpec(designBlueprint, {
    contentPlan,
    intentRoute: route,
    brief,
  });

  artifacts.writeJson(state.requestId, "designBlueprint", designBlueprint);

  artifacts.writeJson(state.requestId, "runSummary", {
    requestId: state.requestId,
    topic: state.userBrief.topic,
    usedFallback: true,
    reason: state.error ?? "fallbackSpec",
    completedSteps: state.completedSteps,
  });

  return {
    contentPlan,
    designBlueprint,
    semanticSpec: spec,
    usedFallback: true,
    error: state.error,
    completedSteps: [...state.completedSteps, "fallbackSpec"],
  };
}
