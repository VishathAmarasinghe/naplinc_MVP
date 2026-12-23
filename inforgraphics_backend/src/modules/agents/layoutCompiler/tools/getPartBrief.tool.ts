import { z } from "zod";
import { tool } from "langchain";
import type { LayoutCompilerDeps } from "../deps";
import { buildPartTaskMessage } from "../lib/partBrief";
import { layoutDocumentSummary } from "../lib/layoutMerge";

export function createGetPartBriefTool(deps: LayoutCompilerDeps) {
  return tool(
    async () => {
      const ctx = deps.runContext;
      const part = ctx.currentPart;
      if (!part) {
        return JSON.stringify({ ok: false, error: "No active part." });
      }
      return JSON.stringify({
        ok: true,
        part,
        brief: buildPartTaskMessage(part, ctx.handoff, ctx, ctx.lastPartErrors ?? undefined),
        layoutSummary: layoutDocumentSummary(ctx.layoutDocument),
        completedPartIds: ctx.completedPartIds,
        pendingNestedIds: Object.keys(ctx.pendingNested),
      });
    },
    {
      name: "get_part_brief",
      description:
        "Returns the current part spec, handoff slice, layout progress, and build rules. Call once at the start of each part episode.",
      schema: z.object({}),
    }
  );
}
