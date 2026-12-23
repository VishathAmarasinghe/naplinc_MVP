import { z } from "zod";
import { tool } from "langchain";
import { filterSvgDiagrams } from "../services/templateCatalog.service";
import { unwrapToolArgs } from "../lib/unwrapToolArgs";

export const filterSvgDiagramsInputSchema = z.object({
  diagramType: z
    .string()
    .optional()
    .describe("e.g. chronology, funnel, hierarchy"),
  category: z.string().optional(),
  orientation: z.enum(["horizontal", "vertical"]).optional(),
  minItemCount: z.number().int().positive().optional(),
  maxItemCount: z.number().int().positive().optional(),
  hasIcons: z.boolean().optional(),
  limit: z.number().int().min(1).max(50).optional(),
});

export type FilterSvgDiagramsInput = z.infer<typeof filterSvgDiagramsInputSchema>;

export function executeFilterSvgDiagrams(raw: unknown) {
  const input = unwrapToolArgs<FilterSvgDiagramsInput>(raw);
  return filterSvgDiagrams(input);
}

export function createFilterSvgDiagramsTool() {
  return tool(
    async (args: FilterSvgDiagramsInput) => {
      return JSON.stringify(executeFilterSvgDiagrams(args));
    },
    {
      name: "filter_svg_diagrams",
      description:
        "Filter SVG diagram registry entries by type, category, orientation, and item count. Read-only; returns top matches.",
      schema: filterSvgDiagramsInputSchema,
    }
  );
}
