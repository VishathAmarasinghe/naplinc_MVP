import type { DesignBlueprint } from "../../shared/contracts/designBlueprint.schema";
import { designBlueprintSchema } from "../../shared/contracts/designBlueprint.schema";
import type { StrategyToolContext } from "../strategyToolContext";
import { normalizeDesignBlueprintInput } from "./blueprintNormalize";

export function hasRecoverableBlueprintDrafts(ctx: StrategyToolContext): boolean {
  return Object.keys(ctx.draftBlueprintSections).length >= 2;
}

export function recoverBlueprintFromDrafts(
  ctx: StrategyToolContext,
  finalizeHints: Record<string, unknown> = {}
): DesignBlueprint | null {
  if (!hasRecoverableBlueprintDrafts(ctx)) return null;

  const normalized = normalizeDesignBlueprintInput(
    {
      ...finalizeHints,
      sections: Object.values(ctx.draftBlueprintSections),
      narrativeFlow: Object.keys(ctx.draftBlueprintSections),
    },
    ctx
  );

  const parsed = designBlueprintSchema.safeParse(normalized);
  return parsed.success ? parsed.data : null;
}
