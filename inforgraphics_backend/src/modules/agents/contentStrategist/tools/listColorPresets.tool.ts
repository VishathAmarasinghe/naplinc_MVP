import { z } from "zod";
import { tool } from "langchain";
import { unwrapToolArgs } from "../lib/unwrapToolArgs";
import { loadColorPresets } from "../services/colorPresets.service";

export const listColorPresetsInputSchema = z.object({
  category: z
    .string()
    .optional()
    .describe("Optional filter: corporate, nature, health, etc."),
});

export type ListColorPresetsInput = z.infer<typeof listColorPresetsInputSchema>;

export function executeListColorPresets(raw: unknown) {
  const input = unwrapToolArgs<ListColorPresetsInput>(raw);
  let presets = loadColorPresets();
  if (input.category?.trim()) {
    const cat = input.category.trim().toLowerCase();
    presets = presets.filter((p) => p.category.toLowerCase() === cat);
  }
  return {
    count: presets.length,
    presets,
  };
}

export function createListColorPresetsTool() {
  return tool(
    async (args: ListColorPresetsInput) => {
      const result = executeListColorPresets(args);
      return JSON.stringify(result);
    },
    {
      name: "list_color_presets",
      description:
        "List available color palettes from the product catalog (id, name, category, sample colors). Call before selecting a palette.",
      schema: listColorPresetsInputSchema,
    }
  );
}
