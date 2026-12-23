import { z } from "zod";
import { tool } from "langchain";
import type { StrategyAgentDeps } from "../strategyToolContext";
import { unwrapToolArgs } from "../../shared/lib/unwrapToolArgs";
import {
  hasNewGatheredFacts,
  mergeGatheredContext,
} from "../services/gatheredContextMerge";

export const recordGatheredContextInputSchema = z.object({
  goal: z.enum(["educate", "viral", "authority", "conversion"]).optional(),
  audience: z.string().optional(),
  depth: z.enum(["overview", "tactical", "deep"]).optional(),
  style: z
    .enum(["minimal_clean", "dense_information_rich", "bold_viral"])
    .optional(),
  assumptions: z.array(z.string()).optional(),
  userNotes: z.array(z.string()).optional(),
});

export function createRecordGatheredContextTool(deps: StrategyAgentDeps) {
  return tool(
    async (args: z.infer<typeof recordGatheredContextInputSchema>) => {
      const input = unwrapToolArgs(args);
      const ctx = deps.toolContext;

      if (ctx.contextRecordCountThisTurn >= 1) {
        return JSON.stringify({
          ok: false,
          message:
            "Context already saved this turn. Ask ONE interview question in <answer>, or call emit_strategy_wireframe if ready.",
        });
      }

      const hasNew = hasNewGatheredFacts(ctx.gatheredContext, input);
      if (!hasNew && Object.keys(ctx.gatheredContext).length > 0) {
        return JSON.stringify({
          ok: false,
          message:
            "No new facts to record. Proceed with ONE question or emit_strategy_wireframe.",
        });
      }

      ctx.gatheredContext = mergeGatheredContext(ctx.gatheredContext, input);
      ctx.contextRecordCountThisTurn += 1;

      return JSON.stringify({
        ok: true,
        message: "Gathered context recorded.",
        gathered: ctx.gatheredContext,
      });
    },
    {
      name: "record_gathered_context",
      description:
        "Save inferred goal, audience, depth, or style ONCE per turn after reading the user message. Do not call repeatedly. After saving, your next action must be either ONE interview question (in <answer>) OR emit_strategy_wireframe when intake is complete.",
      schema: recordGatheredContextInputSchema,
    }
  );
}
