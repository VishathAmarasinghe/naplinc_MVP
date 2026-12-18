import { z } from "zod";
import { tool } from "langchain";
import type { ContentStrategistDeps } from "../deps";
import { unwrapToolArgs } from "../lib/unwrapToolArgs";
import { getFontComboById } from "../services/fontCombos.service";

export const selectFontComboInputSchema = z.object({
  fontComboId: z.string().min(1).describe("Font combo id from list_font_combos"),
});

export type SelectFontComboInput = z.infer<typeof selectFontComboInputSchema>;

export function executeSelectFontCombo(raw: unknown, deps: ContentStrategistDeps) {
  const input = unwrapToolArgs<SelectFontComboInput>(raw);
  const combo = getFontComboById(input.fontComboId);
  if (!combo) {
    return {
      ok: false,
      error: `Unknown fontComboId: ${input.fontComboId}`,
    };
  }
  deps.runContext.selectedFontComboId = combo.id;
  deps.runContext.selectedFontComboLabel = combo.label;
  return {
    ok: true,
    selected: combo,
  };
}

export function createSelectFontComboTool(deps: ContentStrategistDeps) {
  return tool(
    async (args: SelectFontComboInput) => {
      const result = executeSelectFontCombo(args, deps);
      return JSON.stringify(result);
    },
    {
      name: "select_font_combo",
      description:
        "Confirm the chosen font pair by id after reviewing list_font_combos.",
      schema: selectFontComboInputSchema,
    }
  );
}
