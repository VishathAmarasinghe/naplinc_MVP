import { z } from "zod";
import { tool } from "langchain";
import { suggestIconsFromCollection } from "../../contentStrategist/services/iconsClient.service";
import type { LayoutCompilerDeps } from "../deps";

export async function executeSearchIcons(
  args: { query: string; limit?: number },
  deps: LayoutCompilerDeps
): Promise<{ prefix: string; icons: { prefix: string; name: string }[] }> {
  const prefix = deps.runContext.handoff.iconCollectionLock.prefix;
  const icons = await suggestIconsFromCollection(prefix, args.query, args.limit ?? 8);
  return { prefix, icons };
}

export function createSearchIconsTool(deps: LayoutCompilerDeps) {
  return tool(
    async (args: { query: string; limit?: number }) =>
      JSON.stringify(await executeSearchIcons(args, deps)),
    {
      name: "search_icons",
      description:
        "Search icons within the locked handoff iconCollectionLock.prefix only. Never switch prefix.",
      schema: z.object({
        query: z.string().min(1),
        limit: z.number().int().min(1).max(20).optional(),
      }),
    }
  );
}
