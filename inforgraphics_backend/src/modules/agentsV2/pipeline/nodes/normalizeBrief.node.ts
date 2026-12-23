import type { PipelineStateType } from "../../shared/state/pipelineState";

export async function normalizeBriefNode(
  state: PipelineStateType
): Promise<Partial<PipelineStateType>> {
  const brief = state.userBrief;
  return {
    userBrief: {
      topic: brief.topic.trim(),
      audience: brief.audience?.trim(),
      tone: brief.tone?.trim(),
      bullets: brief.bullets?.map((b) => b.trim()).filter(Boolean),
      canvasPreset: brief.canvasPreset,
    },
    completedSteps: [...state.completedSteps, "normalizeBrief"],
  };
}
