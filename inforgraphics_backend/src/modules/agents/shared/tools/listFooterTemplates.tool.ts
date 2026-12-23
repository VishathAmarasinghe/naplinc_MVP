import { z } from "zod";
import { tool } from "langchain";
import { listFooterTemplates } from "../services/templateCatalog.service";
import { unwrapToolArgs } from "../lib/unwrapToolArgs";

export const listFooterTemplatesInputSchema = z.object({
  group: z.string().optional().describe("Filter by template group letter."),
  tags: z
    .array(z.string())
    .optional()
    .describe("Match templates that include any of these tags."),
  closureIntent: z
    .string()
    .optional()
    .describe(
      "Filter by closure intent: conversion, takeaway, follow, proof, attribution, disclaimer, premium."
    ),
  visualWeight: z
    .string()
    .optional()
    .describe("Filter by visual weight: low, medium, high."),
  limit: z
    .number()
    .int()
    .min(1)
    .max(100)
    .optional()
    .describe("Max templates to return (default 25)."),
});

export type ListFooterTemplatesInput = z.infer<
  typeof listFooterTemplatesInputSchema
>;

export function executeListFooterTemplates(raw: unknown) {
  const input = unwrapToolArgs<ListFooterTemplatesInput>(raw);
  return listFooterTemplates(input);
}

export function createListFooterTemplatesTool() {
  return tool(
    async (args: ListFooterTemplatesInput) => {
      return JSON.stringify(executeListFooterTemplates(args));
    },
    {
      name: "list_footer_templates",
      description:
        "List footer templates (ftr-*) from catalog. Read-only. Use before select_footer_template.",
      schema: listFooterTemplatesInputSchema,
    }
  );
}
