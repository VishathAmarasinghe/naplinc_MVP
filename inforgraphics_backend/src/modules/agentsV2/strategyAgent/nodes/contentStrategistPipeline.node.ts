import { hasLlm } from "../../../../lib/llm";
import { runContentStrategist } from "../../../agents/contentStrategist/runContentStrategist";
import { buildFallbackContentPlanForBrief } from "../../../agents/contentStrategist/fallback";
import type { ContentPlan } from "../../../agents/contentStrategist/schemas/contentPlan.schema";
import type { PipelineStateType } from "../../shared/state/pipelineState";
import { contentPlanToDesignBlueprint } from "../services/contentPlanToDesignBlueprint";
import { blueprintToSemanticSpec } from "../services/blueprintToSemanticSpec";
import { createArtifactRecorder } from "../../shared/observability/artifactRecorder";

export async function contentStrategistPipelineNode(
  state: PipelineStateType
): Promise<Partial<PipelineStateType>> {
  const brief = state.userBrief;

  let contentPlan: ContentPlan | null = state.contentPlan;
  let usedFallback = false;

  if (!contentPlan) {
    if (hasLlm()) {
      try {
        const result = await runContentStrategist(brief, {
          signal: undefined,
        });
        contentPlan = result.contentPlan;
        usedFallback = result.usedFallback;
      } catch {
        contentPlan = buildFallbackContentPlanForBrief(brief);
        usedFallback = true;
      }
    } else {
      contentPlan = buildFallbackContentPlanForBrief(brief);
      usedFallback = true;
    }
  }

  const designBlueprint = contentPlanToDesignBlueprint(
    contentPlan,
    brief,
    state.intentRoute
  );
  const semanticSpec = blueprintToSemanticSpec(designBlueprint, {
    contentPlan,
    intentRoute: state.intentRoute ?? undefined,
    brief,
  });

  const artifacts = createArtifactRecorder();
  artifacts.writeJson(state.requestId, "designBlueprint", designBlueprint);

  return {
    contentPlan,
    designBlueprint,
    semanticSpec,
    usedFallback: state.usedFallback || usedFallback,
    completedSteps: [...state.completedSteps, "contentStrategist"],
  };
}
