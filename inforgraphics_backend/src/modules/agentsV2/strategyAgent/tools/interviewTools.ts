import type { StrategyAgentDeps } from "../strategyToolContext";
import { createEmitBlueprintSectionDraftTool } from "./emitBlueprintSectionDraft.tool";
import { createFinalizeDesignBlueprintTool } from "./finalizeDesignBlueprint.tool";
import { createRecordGatheredContextTool } from "./recordGatheredContext.tool";
import { createUpdateDraftBlueprintTool } from "./updateDraftBlueprint.tool";

import { createEmitStrategyWireframeTool } from "./emitStrategyWireframe.tool";

export function createStrategyInterviewTools(deps: StrategyAgentDeps) {
  return [
    createRecordGatheredContextTool(deps),
    createEmitStrategyWireframeTool(deps),
    createEmitBlueprintSectionDraftTool(deps),
    createUpdateDraftBlueprintTool(deps),
    createFinalizeDesignBlueprintTool(deps),
  ];
}
