import { z } from "zod";
import { tool } from "langchain";
import { listHtmlDiagramTemplates } from "../services/templateCatalog.service";
import { unwrapToolArgs } from "../lib/unwrapToolArgs";

export const listHtmlDiagramTemplatesInputSchema = z.object({
  group: z.string().optional(),
  tags: z.array(z.string()).optional(),
  diagramType: z
    .string()
    .optional()
    .describe("e.g. timeline_horizontal, funnel, comparison"),
  diagramCategory: z
    .string()
    .optional()
    .describe("e.g. structural, flow, data"),
  limit: z.number().int().min(1).max(100).optional(),
});

export type ListHtmlDiagramTemplatesInput = z.infer<
  typeof listHtmlDiagramTemplatesInputSchema
>;

export function executeListHtmlDiagramTemplates(raw: unknown) {
  const input = unwrapToolArgs<ListHtmlDiagramTemplatesInput>(raw);
  return listHtmlDiagramTemplates(input);
}

export function createListHtmlDiagramTemplatesTool() {
  return tool(
    async (args: ListHtmlDiagramTemplatesInput) => {
      return JSON.stringify(executeListHtmlDiagramTemplates(args));
    },
    {
      name: "list_html_diagram_templates",
      description:
        "List HTML diagram templates (diag-*) from catalog. Read-only metadata for Agent 1 hints and Agent 2 selection.",
      schema: listHtmlDiagramTemplatesInputSchema,
    }
  );
}
