import { z } from "zod";
import { tool } from "langchain";
import type { StrategyAgentDeps } from "../strategyToolContext";
import { unwrapToolArgs } from "../../shared/lib/unwrapToolArgs";
import { isAllowedIconPrefix, suggestIconsFromCollection } from "../../shared/catalog";

export const suggestIconsInputSchema = z.object({
  prefix: z.string().min(1),
  query: z.string().min(1),
  limit: z.number().int().min(1).max(24).optional().default(12),
});

export async function executeSuggestIcons(
  raw: unknown,
  deps?: StrategyAgentDeps
) {
  const input = unwrapToolArgs<z.infer<typeof suggestIconsInputSchema>>(raw);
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
  deps?.toolContext.emit({
    type: "design.icons_suggested",
    prefix: input.prefix,
    query: input.query,
    count: suggestions.length,
  });
  return {
    ok: true,
    prefix: input.prefix,
    query: input.query,
    count: suggestions.length,
    suggestions,
  };
}

export function createSuggestIconsTool(deps: StrategyAgentDeps) {
  return tool(
    async (args: z.infer<typeof suggestIconsInputSchema>) =>
      JSON.stringify(await executeSuggestIcons(args, deps)),
    {
      name: "suggest_icons",
      description:
        "Search icon names within one Iconify collection prefix. Copy suggestion names exactly into icons map.",
      schema: suggestIconsInputSchema,
    }
  );
}
