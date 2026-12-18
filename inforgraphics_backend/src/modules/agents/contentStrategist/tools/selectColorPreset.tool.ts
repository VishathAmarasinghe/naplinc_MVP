import { z } from "zod";
import { tool } from "langchain";
import type { ContentStrategistDeps } from "../deps";
import { unwrapToolArgs } from "../lib/unwrapToolArgs";
import { getColorPresetById } from "../services/colorPresets.service";

export const selectColorPresetInputSchema = z.object({
  colorPresetId: z.string().min(1).describe("Palette id from list_color_presets"),
});

export type SelectColorPresetInput = z.infer<typeof selectColorPresetInputSchema>;

export function executeSelectColorPreset(raw: unknown, deps: ContentStrategistDeps) {
  const input = unwrapToolArgs<SelectColorPresetInput>(raw);
  const preset = getColorPresetById(input.colorPresetId);
  if (!preset) {
    return {
      ok: false,
      error: `Unknown colorPresetId: ${input.colorPresetId}`,
    };
  }
  deps.runContext.selectedColorPresetId = preset.id;
  deps.runContext.selectedColorPresetName = preset.name;
  return {
    ok: true,
    selected: preset,
  };
}

export function createSelectColorPresetTool(deps: ContentStrategistDeps) {
  return tool(
    async (args: SelectColorPresetInput) => {
      const result = executeSelectColorPreset(args, deps);
      return JSON.stringify(result);
    },
    {
      name: "select_color_preset",
      description:
        "Confirm the chosen color palette by id after reviewing list_color_presets.",
      schema: selectColorPresetInputSchema,
    }
  );
}
