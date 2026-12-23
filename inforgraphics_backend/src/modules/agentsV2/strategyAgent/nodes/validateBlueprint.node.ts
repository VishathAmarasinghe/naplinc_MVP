import { designBlueprintSchema } from "../../shared/contracts/designBlueprint.schema";
import type { PipelineStateType } from "../../shared/state/pipelineState";
import { createArtifactRecorder } from "../../shared/observability/artifactRecorder";

export async function validateBlueprintNode(
  state: PipelineStateType
): Promise<Partial<PipelineStateType>> {
  const artifacts = createArtifactRecorder();

  if (!state.designBlueprint) {
    artifacts.writeJson(state.requestId, "validation", {
      stage: "validateBlueprint",
      kind: "missing",
      ok: false,
    });
    return {
      error: state.error ?? "No design blueprint produced.",
      completedSteps: [...state.completedSteps, "validateBlueprint:missing"],
    };
  }

  const parsed = designBlueprintSchema.safeParse(state.designBlueprint);
  if (!parsed.success) {
    artifacts.writeJson(state.requestId, "validation", {
      stage: "validateBlueprint",
      kind: "schema",
      ok: false,
      issues: parsed.error.issues,
    });
    return {
      designBlueprint: null,
      semanticSpec: null,
      error: "Design blueprint failed schema validation.",
      completedSteps: [...state.completedSteps, "validateBlueprint:invalid"],
    };
  }

  artifacts.writeJson(state.requestId, "validation", {
    stage: "validateBlueprint",
    ok: true,
    sectionCount: parsed.data.sections.length,
    patterns: parsed.data.sections.map((s) => s.visualPattern),
  });

  return {
    designBlueprint: parsed.data,
    completedSteps: [...state.completedSteps, "validateBlueprint"],
  };
}
