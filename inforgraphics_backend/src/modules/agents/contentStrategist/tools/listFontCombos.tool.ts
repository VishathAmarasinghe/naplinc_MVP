import { z } from "zod";
import { tool } from "langchain";
import { unwrapToolArgs } from "../lib/unwrapToolArgs";
import { loadFontCombos } from "../services/fontCombos.service";

export const listFontCombosInputSchema = z.object({
  category: z
    .string()
    .optional()
    .describe("Optional filter key: featured, modern, classic, etc."),
  featuredOnly: z.boolean().optional().describe("If true, return only featured combos"),
});

export type ListFontCombosInput = z.infer<typeof listFontCombosInputSchema>;

export function executeListFontCombos(raw: unknown) {
  const input = unwrapToolArgs<ListFontCombosInput>(raw);
  let combos = loadFontCombos();
  if (input.featuredOnly) {
    combos = combos.filter((c) => c.isFeatured);
  }
  if (input.category?.trim()) {
    const cat = input.category.trim().toLowerCase();
    combos = combos.filter((combo) =>
      combo.categories.some((category) => category.toLowerCase() === cat)
    );
  }
  return {
    count: combos.length,
    combos,
  };
}

export function createListFontCombosTool() {
  return tool(
    async (args: ListFontCombosInput) => {
      const result = executeListFontCombos(args);
      return JSON.stringify(result);
    },
    {
      name: "list_font_combos",
      description:
        "List font combos. Pass category from route_brief (featured, modern, classic). Call after route_brief.",
      schema: listFontCombosInputSchema,
    }
  );
}
