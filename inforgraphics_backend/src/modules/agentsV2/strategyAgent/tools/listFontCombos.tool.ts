import { z } from "zod";
import { tool } from "langchain";
import { unwrapToolArgs } from "../../shared/lib/unwrapToolArgs";
import { loadFontCombos } from "../../shared/catalog";

export const listFontCombosInputSchema = z.object({
  category: z.string().optional(),
});

export function executeListFontCombos(raw: unknown) {
  const input = unwrapToolArgs<{ category?: string }>(raw);
  let combos = loadFontCombos();
  if (input.category?.trim()) {
    const cat = input.category.trim().toLowerCase();
    combos = combos.filter((c) =>
      c.categories.some((x) => x.toLowerCase() === cat)
    );
  }
  return { count: combos.length, combos };
}

export function createListFontCombosTool() {
  return tool(
    async (args: z.infer<typeof listFontCombosInputSchema>) =>
      JSON.stringify(executeListFontCombos(args)),
    {
      name: "list_font_combos",
      description: "List font pairings. Pass category from the intent route.",
      schema: listFontCombosInputSchema,
    }
  );
}
