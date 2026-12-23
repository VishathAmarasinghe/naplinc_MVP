import { semanticLayoutSpecSchema } from "../../shared/contracts/semanticLayoutSpec.schema";
import type { PipelineStateType } from "../../shared/state/pipelineState";
import { validateSpecVariety } from "../services/specVarietyValidation";
import { createArtifactRecorder } from "../../shared/observability/artifactRecorder";

export async function validateSpecNode(
  state: PipelineStateType
): Promise<Partial<PipelineStateType>> {
  const artifacts = createArtifactRecorder();
  if (!state.semanticSpec) {
    artifacts.writeJson(state.requestId, "error", {
      stage: "validateSpec",
      reason: "missing_semantic_spec",
      message: state.error ?? "No semantic spec produced by strategy agent.",
    });
    return {
      error: state.error ?? "No semantic spec produced by strategy agent.",
      completedSteps: [...state.completedSteps, "validateSpec:missing"],
    };
  }

  const parsed = semanticLayoutSpecSchema.safeParse(state.semanticSpec);
  if (!parsed.success) {
    artifacts.writeJson(state.requestId, "validation", {
      stage: "validateSpec",
      kind: "schema",
      ok: false,
      issues: parsed.error.issues,
    });
    return {
      semanticSpec: null,
      error: "Semantic spec failed schema validation.",
      completedSteps: [...state.completedSteps, "validateSpec:invalid"],
    };
  }

  const varietyErrors = validateSpecVariety(parsed.data);
  if (varietyErrors.length > 0) {
    artifacts.writeJson(state.requestId, "validation", {
      stage: "validateSpec",
      kind: "variety",
      ok: false,
      errors: varietyErrors,
    });
    return {
      semanticSpec: null,
      error: varietyErrors.join("; "),
      completedSteps: [...state.completedSteps, "validateSpec:variety"],
    };
  }

  artifacts.writeJson(state.requestId, "validation", {
    stage: "validateSpec",
    ok: true,
  });
  return {
    semanticSpec: parsed.data,
    error: null,
    completedSteps: [...state.completedSteps, "validateSpec"],
  };
}
