import { z } from "zod";
import type { AgentsV2StreamEvent } from "../shared/events/pipeline.events";
import { eventTimestamp } from "../shared/events/pipeline.events";
import { semanticLayoutSpecSchema } from "../shared/contracts/semanticLayoutSpec.schema";
import { spatialBlueprintSchema } from "../layoutPlanner/schemas/spatialBlueprint.schema";
import { compileFromBlueprint } from "./runCompileFromBlueprint";

/** @deprecated Grid compile — retained for unit tests only (Phase R4). */
export const compileRequestSchema = z.object({
  spec: semanticLayoutSpecSchema,
  layoutPlan: spatialBlueprintSchema,
});

export async function compileFromRequest(
  body: z.infer<typeof compileRequestSchema>,
  options?: {
    requestId?: string;
    send?: (ev: AgentsV2StreamEvent) => void;
  }
) {
  const parsed = compileRequestSchema.parse(body);
  const requestId = options?.requestId ?? "compile";

  const emit = (partial: Record<string, unknown>) => {
    if (!options?.send) return;
    options.send({
      ...partial,
      requestId,
      timestamp: eventTimestamp(),
    } as AgentsV2StreamEvent);
  };

  return compileFromBlueprint(parsed.spec, parsed.layoutPlan, emit, {
    requestId,
  });
}
