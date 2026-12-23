import { z } from "zod";
import { tool } from "langchain";
import { listHeaderTemplates } from "../services/templateCatalog.service";
import { unwrapToolArgs } from "../lib/unwrapToolArgs";

export const listHeaderTemplatesInputSchema = z.object({
  group: z
    .string()
    .optional()
    .describe("Filter by template group letter, e.g. A, B, C."),
  tags: z
    .array(z.string())
    .optional()
    .describe("Match templates that include any of these tags."),
  iconPosition: z
    .string()
    .optional()
    .describe("Filter by icon position: none, start, end, top, etc."),
  limit: z
    .number()
    .int()
    .min(1)
    .max(100)
    .optional()
    .describe("Max templates to return (default 25)."),
});

export type ListHeaderTemplatesInput = z.infer<
  typeof listHeaderTemplatesInputSchema
>;

export function executeListHeaderTemplates(raw: unknown) {
  const input = unwrapToolArgs<ListHeaderTemplatesInput>(raw);
  return listHeaderTemplates(input);
}

export function createListHeaderTemplatesTool() {
  return tool(
    async (args: ListHeaderTemplatesInput) => {
      return JSON.stringify(executeListHeaderTemplates(args));
    },
    {
      name: "list_header_templates",
      description:
        "List header templates (hdr-*) from catalog. Read-only. Use before select_header_template.",
      schema: listHeaderTemplatesInputSchema,
    }
  );
}
