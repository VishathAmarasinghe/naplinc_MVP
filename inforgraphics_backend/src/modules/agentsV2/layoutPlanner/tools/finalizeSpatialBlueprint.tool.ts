import { z } from "zod";
import { tool } from "langchain";
import type { LayoutPlannerAgentDeps } from "../agent/layoutPlannerToolContext";
import { unwrapToolArgs } from "../../shared/lib/unwrapToolArgs";
import { formatValidationErrors } from "../../shared/lib/formatValidationErrors";
import {
  MAX_LAYOUT_PLANNER_FINALIZE_ATTEMPTS,
} from "../agent/layoutPlannerToolContext";
import {
  spatialDecisionsDraftSchema,
  finalizeSpatialBlueprintInputSchema,
} from "../schemas/spatialDecisionsDraft.schema";
import { ALLOWED_LAYOUT_PATTERNS } from "../schemas/spatialBlueprint.schema";

export async function executeFinalizeSpatialBlueprint(
  raw: unknown,
  deps: LayoutPlannerAgentDeps
) {
  deps.toolContext.finalizeAttempts += 1;
  const attempt = deps.toolContext.finalizeAttempts;

  if (attempt > MAX_LAYOUT_PLANNER_FINALIZE_ATTEMPTS) {
    return {
      ok: false,
      attempt,
      maxAttempts: MAX_LAYOUT_PLANNER_FINALIZE_ATTEMPTS,
      errors: ["Maximum finalize attempts exceeded."],
    };
  }

  const unwrapped = unwrapToolArgs<Record<string, unknown>>(raw);
  const parsed = spatialDecisionsDraftSchema.safeParse(unwrapped);
  if (!parsed.success) {
    return {
      ok: false,
      attempt,
      errors: formatValidationErrors(parsed.error.issues),
    };
  }

  const draft = parsed.data;
  const errors: string[] = [];

  for (const section of draft.sections) {
    if (
      !ALLOWED_LAYOUT_PATTERNS.includes(
        section.layoutPatternId as (typeof ALLOWED_LAYOUT_PATTERNS)[number]
      )
    ) {
      errors.push(`Invalid layoutPatternId for ${section.sectionId}`);
    }
    if (section.rowSpanHint < 4 || section.rowSpanHint > 20) {
      errors.push(`rowSpanHint out of range for ${section.sectionId}`);
    }
  }

  const sum = draft.sections.reduce((s, sec) => s + sec.rowSpanHint, 0);
  if (sum > 24) {
    errors.push(`rowSpanHint sum ${sum} exceeds 24 — reduce section spans`);
  }

  if (errors.length > 0) {
    return { ok: false, attempt, errors };
  }

  deps.toolContext.finalizedDraft = draft;
  return {
    ok: true,
    message: "Spatial decisions accepted. Do not call more tools.",
  };
}

export function createFinalizeSpatialBlueprintTool(deps: LayoutPlannerAgentDeps) {
  return tool(
    async (args: z.infer<typeof finalizeSpatialBlueprintInputSchema>) =>
      JSON.stringify(await executeFinalizeSpatialBlueprint(args, deps)),
    {
      name: "finalize_spatial_blueprint",
      description: `Submit spatial zoning decisions (no root rowStart). Max ${MAX_LAYOUT_PLANNER_FINALIZE_ATTEMPTS} attempts. Include flow, sections with layoutPatternId, rowSpanHint, visualWeight, nestedZones.`,
      schema: finalizeSpatialBlueprintInputSchema,
    }
  );
}
