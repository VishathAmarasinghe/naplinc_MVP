import type { StrategyAgentDeps } from "../strategyToolContext";
import { createEmitBlueprintSectionDraftTool } from "./emitBlueprintSectionDraft.tool";
import { createFinalizeDesignBlueprintTool } from "./finalizeDesignBlueprint.tool";

/** Phase 2: Design Blueprint tools — intent route supplies design defaults. */
export function createStrategyAgentTools(deps: StrategyAgentDeps) {
  return [
    createEmitBlueprintSectionDraftTool(deps),
    createFinalizeDesignBlueprintTool(deps),
  ];
}
