import { z } from "zod";
import { tool } from "langchain";
import type { StrategyAgentDeps } from "../strategyToolContext";
import { unwrapToolArgs } from "../../shared/lib/unwrapToolArgs";
import { getFontComboById } from "../../shared/catalog";

export const selectFontComboInputSchema = z.object({
  fontComboId: z.string().min(1),
});

export function executeSelectFontCombo(raw: unknown, deps: StrategyAgentDeps) {
  const input = unwrapToolArgs<{ fontComboId: string }>(raw);
  const combo = getFontComboById(input.fontComboId);
  if (!combo) {
    return { ok: false, error: `Unknown fontComboId: ${input.fontComboId}` };
  }
  deps.toolContext.selectedFontComboId = combo.id;
  deps.toolContext.selectedFontComboLabel = combo.label;
  deps.toolContext.emit({
    type: "design.font_selected",
    fontComboId: combo.id,
    fontComboLabel: combo.label,
  });
  return { ok: true, selected: combo };
}

export function createSelectFontComboTool(deps: StrategyAgentDeps) {
  return tool(
    async (args: z.infer<typeof selectFontComboInputSchema>) =>
      JSON.stringify(executeSelectFontCombo(args, deps)),
    {
      name: "select_font_combo",
      description: "Confirm the chosen font combo by id after list_font_combos.",
      schema: selectFontComboInputSchema,
    }
  );
}
