import { z } from "zod";
import { tool } from "langchain";
import { listCardTemplates } from "../services/templateCatalog.service";
import { unwrapToolArgs } from "../lib/unwrapToolArgs";

export const listCardTemplatesInputSchema = z.object({
  group: z
    .string()
    .optional()
    .describe(
      'Card group id from catalog ("1", "2", …) — not "crd-". Prefer omitting group and use infoFormat or limit only.'
    ),
  tags: z
    .array(z.string())
    .optional()
    .describe("Match templates that include any of these tags."),
  infoFormat: z
    .string()
    .optional()
    .describe(
      "Filter by info format, e.g. stat_list, kpi, table, comparison, process."
    ),
  limit: z
    .number()
    .int()
    .min(1)
    .max(100)
    .optional()
    .describe("Max templates to return (default 25)."),
});

export type ListCardTemplatesInput = z.infer<typeof listCardTemplatesInputSchema>;

export function executeListCardTemplates(raw: unknown) {
  const input = unwrapToolArgs<ListCardTemplatesInput>(raw);
  return listCardTemplates(input);
}

export function createListCardTemplatesTool() {
  return tool(
    async (args: ListCardTemplatesInput) => {
      return JSON.stringify(executeListCardTemplates(args));
    },
    {
      name: "list_card_templates",
      description:
        "List card templates (crd-*). Call once with limit:15 (no group=crd-). If empty, response includes default templates.",
      schema: listCardTemplatesInputSchema,
    }
  );
}
