import type { ContentStrategistDeps } from "../deps";
import { createFinalizeStrategistHandoffTool } from "./finalizeStrategistHandoff.tool";
import { createListColorPresetsTool } from "./listColorPresets.tool";
import { createListFontCombosTool } from "./listFontCombos.tool";
import { createSelectColorPresetTool } from "./selectColorPreset.tool";
import { createSelectFontComboTool } from "./selectFontCombo.tool";
import { createSuggestIconsTool } from "./suggestIcons.tool";

export function createContentStrategistTools(deps: ContentStrategistDeps) {
  return [
    createListColorPresetsTool(),
    createSelectColorPresetTool(deps),
    createListFontCombosTool(),
    createSelectFontComboTool(deps),
    createSuggestIconsTool(),
    createFinalizeStrategistHandoffTool(deps),
  ];
}

export { executeListColorPresets } from "./listColorPresets.tool";
export { executeSelectColorPreset } from "./selectColorPreset.tool";
export { executeListFontCombos } from "./listFontCombos.tool";
export { executeSelectFontCombo } from "./selectFontCombo.tool";
export { executeSuggestIcons } from "./suggestIcons.tool";
export { executeFinalizeStrategistHandoff } from "./finalizeStrategistHandoff.tool";
