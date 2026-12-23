import type { PipelineStateType } from "../../shared/state/pipelineState";
import { createLayoutScaffoldFromSpec } from "../../patchEngine/createLayoutScaffold";
import { planSectionCompileJobs } from "../input/planSectionCompileJobs";

export async function createLayoutScaffoldNode(
  state: PipelineStateType
): Promise<Partial<PipelineStateType>> {
  if (!state.semanticSpec) {
    return {
      error: state.error ?? "Missing semantic spec for layout scaffold.",
      completedSteps: [...state.completedSteps, "createLayoutScaffold:skipped"],
    };
  }

  const layout = createLayoutScaffoldFromSpec(state.semanticSpec);
  return {
    layout: layout as unknown as Record<string, unknown>,
    completedSteps: [...state.completedSteps, "createLayoutScaffold"],
  };
}

export async function sectionSchedulerNode(
  state: PipelineStateType
): Promise<Partial<PipelineStateType>> {
  if (!state.semanticSpec || !state.layoutPlan) {
    return {
      completedSteps: [...state.completedSteps, "sectionScheduler:skipped"],
    };
  }

  const compileJobs = planSectionCompileJobs(state.semanticSpec, state.layoutPlan);
  return {
    compileJobs,
    completedSteps: [...state.completedSteps, "sectionScheduler"],
  };
}
