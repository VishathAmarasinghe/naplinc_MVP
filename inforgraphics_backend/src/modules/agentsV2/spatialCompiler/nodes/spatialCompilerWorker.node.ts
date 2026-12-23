import type { PipelineStateType } from "../../shared/state/pipelineState";
import { buildSectionCompilePayload } from "../input/planSectionCompileJobs";
import { runSectionCompilerWorker } from "../agent/runSectionCompilerWorker";
import type { LayoutNode } from "../../../agents/layoutCompiler/types/layoutDocument.types";

export async function spatialCompilerWorkerNode(
  state: PipelineStateType
): Promise<Partial<PipelineStateType>> {
  if (!state.semanticSpec || !state.compileJobs?.length) {
    return {
      completedSteps: [...state.completedSteps, "spatialCompilerWorker:skipped"],
    };
  }

  const pendingPatches = [...(state.pendingPatches ?? [])];
  const completedParts = [...state.completedParts];
  const sectionErrors = { ...(state.sectionErrors ?? {}) };
  const pendingNestedByParent: Record<string, LayoutNode[]> = {};

  for (const job of state.compileJobs) {
    if (completedParts.includes(job.partId)) continue;
    try {
      const payload = buildSectionCompilePayload(state.semanticSpec, job);
      const pendingNested =
        job.kind === "root_section" ? pendingNestedByParent[job.sectionId] ?? [] : [];

      const result = await runSectionCompilerWorker({
        payload,
        job,
        pendingNested,
        requestId: state.requestId,
      });

      if (job.kind === "nested_section" && job.parentSectionId) {
        const list = pendingNestedByParent[job.parentSectionId] ?? [];
        list.push(result.sectionNode);
        pendingNestedByParent[job.parentSectionId] = list;
      }

      if (!result.skipPatch) {
        pendingPatches.push(result.patch);
      }
      completedParts.push(job.partId);
    } catch (err) {
      sectionErrors[job.sectionId] =
        err instanceof Error ? err.message : "Compile failed";
    }
  }

  return {
    pendingPatches,
    completedParts,
    sectionErrors,
    completedSteps: [...state.completedSteps, "spatialCompilerWorker"],
  };
}
