import { z } from "zod";
import { tool } from "langchain";
import type { StrategyAgentDeps } from "../strategyToolContext";
import { unwrapToolArgs } from "../../shared/lib/unwrapToolArgs";
import { formatValidationErrors } from "../../shared/lib/formatValidationErrors";
import {
  assertNoForbiddenBlueprintKeys,
  designBlueprintSchema,
  finalizeDesignBlueprintInputSchema,
} from "../../shared/contracts/designBlueprint.schema";
import type { DesignBlueprint } from "../../shared/contracts/designBlueprint.schema";
import { normalizeDesignBlueprintInput } from "../services/blueprintNormalize";
import {
  hasRecoverableBlueprintDrafts,
  recoverBlueprintFromDrafts,
} from "../services/buildBlueprintFromDraftSections";
import { blueprintToSemanticSpec } from "../services/blueprintToSemanticSpec";
import { MAX_FINALIZE_ATTEMPTS } from "../strategyToolContext";

export type FinalizeDesignBlueprintResult =
  | { ok: true; blueprint: DesignBlueprint; message: string }
  | {
      ok: false;
      errors: string[];
      attempt: number;
      maxAttempts: number;
      stopRetrying?: boolean;
      fixGuide?: string;
    };

const FIX_GUIDE = `Example section:
{
  "id": "comparison",
  "role": "comparison",
  "purpose": "Contrast prompting vs skills",
  "visualPattern": "two_column_comparison",
  "priority": "high",
  "densityTarget": "medium",
  "components": [{ "type": "comparison", "count": 3, "structure": ["left_column", "right_column"] }],
  "layoutRules": ["equal column width", "max 3 bullets per side"],
  "constraints": { "mustAvoid": ["long paragraphs"], "mustInclude": [] }
}`;

export async function executeFinalizeDesignBlueprint(
  rawArgs: unknown,
  deps: StrategyAgentDeps
): Promise<FinalizeDesignBlueprintResult> {
  deps.toolContext.finalizeAttempts += 1;
  const attempt = deps.toolContext.finalizeAttempts;
  const unwrapped = unwrapToolArgs<Record<string, unknown>>(rawArgs);

  if (attempt > MAX_FINALIZE_ATTEMPTS) {
    const fromDrafts = recoverBlueprintFromDrafts(deps.toolContext, unwrapped);
    if (fromDrafts) {
      return acceptBlueprint(deps, fromDrafts, true);
    }
    return {
      ok: false,
      attempt,
      maxAttempts: MAX_FINALIZE_ATTEMPTS,
      stopRetrying: true,
      errors: [`Maximum finalize attempts (${MAX_FINALIZE_ATTEMPTS}) exceeded.`],
      fixGuide: FIX_GUIDE,
    };
  }

  const normalized = normalizeDesignBlueprintInput(unwrapped, deps.toolContext);
  const forbidden = assertNoForbiddenBlueprintKeys(normalized);
  if (forbidden.length > 0) {
    return {
      ok: false,
      attempt,
      maxAttempts: MAX_FINALIZE_ATTEMPTS,
      errors: forbidden,
      fixGuide: FIX_GUIDE,
    };
  }

  const parsed = designBlueprintSchema.safeParse(normalized);
  if (!parsed.success) {
    if (hasRecoverableBlueprintDrafts(deps.toolContext) && attempt >= MAX_FINALIZE_ATTEMPTS) {
      const fromDrafts = recoverBlueprintFromDrafts(deps.toolContext, unwrapped);
      if (fromDrafts) return acceptBlueprint(deps, fromDrafts, true);
    }
    return {
      ok: false,
      attempt,
      maxAttempts: MAX_FINALIZE_ATTEMPTS,
      stopRetrying: attempt >= MAX_FINALIZE_ATTEMPTS,
      errors: formatValidationErrors(parsed.error.issues),
      fixGuide: FIX_GUIDE,
    };
  }

  return acceptBlueprint(deps, parsed.data, false);
}

function acceptBlueprint(
  deps: StrategyAgentDeps,
  blueprint: DesignBlueprint,
  fromDraftRecovery: boolean
): FinalizeDesignBlueprintResult {
  deps.toolContext.finalizedBlueprint = blueprint;

  const route = deps.toolContext.intentRoute;
  const spec = blueprintToSemanticSpec(blueprint, {
    intentRoute: route ?? undefined,
    brief: deps.toolContext.userBrief,
  });
  deps.toolContext.finalizedSpec = spec;

  if (deps.toolContext.interviewMode) {
    const locked = {
      ...blueprint,
      approval: {
        ...blueprint.approval,
        status: "locked" as const,
      },
    };
    deps.toolContext.finalizedBlueprint = locked;
    deps.toolContext.sessionDraftBlueprint = locked;
    deps.toolContext.emit({ type: "blueprint.complete", blueprint: locked });
    deps.toolContext.emit({
      type: "blueprint.locked",
      blueprint: locked,
      spec,
    });
    deps.toolContext.emit({
      type: "strategy.ready_to_generate",
      sessionId: deps.toolContext.requestId,
      blueprint: locked,
      spec,
      brief: deps.toolContext.userBrief,
    });
  } else {
    deps.toolContext.emit({
      type: "blueprint.complete",
      blueprint,
    });
    deps.toolContext.emit({
      type: "strategy.complete",
      spec,
    });
  }

  const note = fromDraftRecovery
    ? " Blueprint accepted from streamed section drafts."
    : "";

  return {
    ok: true,
    blueprint,
    message: `Design blueprint accepted.${note} Do not call any more tools.`,
  };
}

export function createFinalizeDesignBlueprintTool(deps: StrategyAgentDeps) {
  return tool(
    async (args: z.infer<typeof finalizeDesignBlueprintInputSchema>) =>
      JSON.stringify(await executeFinalizeDesignBlueprint(args, deps)),
    {
      name: "finalize_design_blueprint",
      description: `Submit the complete Design Blueprint (version 1). Max ${MAX_FINALIZE_ATTEMPTS} validation attempts.

WORKFLOW:
1. emit_blueprint_section_draft once per section.
2. finalize_design_blueprint once with full sections[] merged from drafts.

NO HTML/CSS/templates/grid coordinates.
approval.status should be "locked" for pipeline runs.

${FIX_GUIDE}`,
      schema: finalizeDesignBlueprintInputSchema,
    }
  );
}
