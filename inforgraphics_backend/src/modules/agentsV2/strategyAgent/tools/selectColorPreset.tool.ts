import { z } from "zod";
import { tool } from "langchain";
import type { StrategyAgentDeps } from "../strategyToolContext";
import { unwrapToolArgs } from "../../shared/lib/unwrapToolArgs";
import { getColorPresetById } from "../../shared/catalog";

export const selectColorPresetInputSchema = z.object({
  colorPresetId: z.string().min(1),
});

export function executeSelectColorPreset(raw: unknown, deps: StrategyAgentDeps) {
  const input = unwrapToolArgs<{ colorPresetId: string }>(raw);
  const preset = getColorPresetById(input.colorPresetId);
  if (!preset) {
    return { ok: false, error: `Unknown colorPresetId: ${input.colorPresetId}` };
  }
  deps.toolContext.selectedColorPresetId = preset.id;
  deps.toolContext.selectedColorPresetName = preset.name;
  deps.toolContext.emit({
    type: "design.palette_selected",
    colorPresetId: preset.id,
    colorPresetName: preset.name,
  });
  return { ok: true, selected: preset };
}

export function createSelectColorPresetTool(deps: StrategyAgentDeps) {
  return tool(
    async (args: z.infer<typeof selectColorPresetInputSchema>) =>
      JSON.stringify(executeSelectColorPreset(args, deps)),
    {
      name: "select_color_preset",
      description: "Confirm the chosen color palette by id after list_color_presets.",
      schema: selectColorPresetInputSchema,
    }
  );
}
