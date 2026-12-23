import type { ContentStrategistDeps } from "../deps";
import { createSharedCatalogTools } from "../../shared/tools";
import { createFinalizeContentPlanTool } from "./finalizeContentPlan.tool";
import { createListColorPresetsTool } from "./listColorPresets.tool";
import { createListFontCombosTool } from "./listFontCombos.tool";
import { createSelectColorPresetTool } from "./selectColorPreset.tool";
import { createSelectFontComboTool } from "./selectFontCombo.tool";
import { createPickAlternateDesignTool } from "./pickAlternateDesign.tool";
import { createRouteBriefTool } from "./routeBrief.tool";
import { createSuggestIconsTool } from "./suggestIcons.tool";

export function createContentStrategistTools(deps: ContentStrategistDeps) {
  return [
    ...createSharedCatalogTools(),
    createRouteBriefTool(deps),
    createListColorPresetsTool(),
    createSelectColorPresetTool(deps),
    createListFontCombosTool(),
    createSelectFontComboTool(deps),
    createSuggestIconsTool(),
    createPickAlternateDesignTool(deps),
    createFinalizeContentPlanTool(deps),
  ];
}

export { executeFinalizeContentPlan } from "./finalizeContentPlan.tool";

export { executeListColorPresets } from "./listColorPresets.tool";
export { executeSelectColorPreset } from "./selectColorPreset.tool";
export { executeListFontCombos } from "./listFontCombos.tool";
export { executeSelectFontCombo } from "./selectFontCombo.tool";
export { executeSuggestIcons } from "./suggestIcons.tool";
export { executeFinalizeStrategistHandoff } from "./finalizeStrategistHandoff.tool";
