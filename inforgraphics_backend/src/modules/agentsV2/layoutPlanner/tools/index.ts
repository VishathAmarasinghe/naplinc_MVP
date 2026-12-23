import type { LayoutPlannerAgentDeps } from "../agent/layoutPlannerToolContext";
import { createListAllowedPatternsTool } from "./listAllowedPatterns.tool";
import { createEmitZoneDraftTool } from "./emitZoneDraft.tool";
import { createFinalizeSpatialBlueprintTool } from "./finalizeSpatialBlueprint.tool";

export function createLayoutPlannerTools(deps: LayoutPlannerAgentDeps) {
  return [
    createListAllowedPatternsTool(),
    createEmitZoneDraftTool(deps),
    createFinalizeSpatialBlueprintTool(deps),
  ];
}
