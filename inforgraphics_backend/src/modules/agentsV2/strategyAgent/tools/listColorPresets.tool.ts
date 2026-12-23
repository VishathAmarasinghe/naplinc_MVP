import { z } from "zod";
import { tool } from "langchain";
import { unwrapToolArgs } from "../../shared/lib/unwrapToolArgs";
import { loadColorPresets } from "../../shared/catalog";

export const listColorPresetsInputSchema = z.object({
  category: z.string().optional(),
});

export function executeListColorPresets(raw: unknown) {
  const input = unwrapToolArgs<{ category?: string }>(raw);
  let presets = loadColorPresets();
  if (input.category?.trim()) {
    const cat = input.category.trim().toLowerCase();
    presets = presets.filter((p) => p.category.toLowerCase() === cat);
  }
  return { count: presets.length, presets };
}

export function createListColorPresetsTool() {
  return tool(
    async (args: z.infer<typeof listColorPresetsInputSchema>) =>
      JSON.stringify(executeListColorPresets(args)),
    {
      name: "list_color_presets",
      description:
        "List color palettes. Pass category from the intent route (e.g. education, corporate).",
      schema: listColorPresetsInputSchema,
    }
  );
}
