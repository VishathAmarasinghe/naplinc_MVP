import { z } from "zod";
import { tool } from "langchain";
import type { LayoutPlannerAgentDeps } from "../agent/layoutPlannerToolContext";
import { unwrapToolArgs } from "../../shared/lib/unwrapToolArgs";
import { sectionDecisionDraftSchema } from "../schemas/spatialDecisionsDraft.schema";

export const emitZoneDraftInputSchema = z.object({
  zone: sectionDecisionDraftSchema,
});

export function executeEmitZoneDraft(raw: unknown, deps: LayoutPlannerAgentDeps) {
  const input = unwrapToolArgs<z.infer<typeof emitZoneDraftInputSchema>>(raw);
  deps.toolContext.emit({
    type: "layout.zone.draft",
    sectionId: input.zone.sectionId,
    zone: input.zone as unknown as Record<string, unknown>,
  });
  return { ok: true, sectionId: input.zone.sectionId };
}

export function createEmitZoneDraftTool(deps: LayoutPlannerAgentDeps) {
  return tool(
    async (args: z.infer<typeof emitZoneDraftInputSchema>) =>
      JSON.stringify(executeEmitZoneDraft(args, deps)),
    {
      name: "emit_zone_draft",
      description:
        "Stream a partial section zone plan (no root rowStart). Call once per section before finalize.",
      schema: emitZoneDraftInputSchema,
    }
  );
}
