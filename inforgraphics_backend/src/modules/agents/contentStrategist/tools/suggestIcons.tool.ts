import { z } from "zod";
import { tool } from "langchain";
import { unwrapToolArgs } from "../lib/unwrapToolArgs";
import {
  isAllowedIconPrefix,
  suggestIconsFromCollection,
} from "../services/iconsClient.service";

export const suggestIconsInputSchema = z.object({
  prefix: z
    .string()
    .min(1)
    .describe("Single icon collection prefix, e.g. material-symbols"),
  query: z.string().min(1).describe("Semantic search terms, e.g. speed growth verified"),
  limit: z.number().int().min(1).max(24).optional().default(12),
});

export type SuggestIconsInput = z.infer<typeof suggestIconsInputSchema>;

export async function executeSuggestIcons(raw: unknown) {
  const input = unwrapToolArgs<SuggestIconsInput>(raw);
  if (!isAllowedIconPrefix(input.prefix)) {
    return {
      ok: false,
      error: `Prefix "${input.prefix}" is not in the allowed catalog.`,
      suggestions: [],
    };
  }
  const suggestions = await suggestIconsFromCollection(
    input.prefix,
    input.query,
    input.limit ?? 12
  );
  return {
    ok: true,
    prefix: input.prefix,
    query: input.query,
    count: suggestions.length,
    suggestions,
  };
}

export function createSuggestIconsTool() {
  return tool(
    async (args: SuggestIconsInput) => {
      const result = await executeSuggestIcons(args);
      return JSON.stringify(result);
    },
    {
      name: "suggest_icons",
      description:
        "Search icon names within one Iconify collection prefix. Use the same prefix you will lock in iconCollectionLock.",
      schema: suggestIconsInputSchema,
    }
  );
}
