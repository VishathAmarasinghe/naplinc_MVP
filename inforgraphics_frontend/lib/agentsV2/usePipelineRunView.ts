"use client";

import { useGenerationSessionStore } from "@/stores/generationSessionStore";
import type { PipelineRunView } from "@/lib/agentsV2/pipelineRunView";

export type { PipelineRunView } from "@/lib/agentsV2/pipelineRunView";

export function usePipelineRunView(runId: string): PipelineRunView | null {
  return useGenerationSessionStore((state) => state.runViews[runId] ?? null);
}
