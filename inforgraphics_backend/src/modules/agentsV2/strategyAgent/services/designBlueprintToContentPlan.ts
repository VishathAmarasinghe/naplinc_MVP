import type { ContentPlan } from "../../../agents/contentStrategist/schemas/contentPlan.schema";
import type { DesignBlueprint } from "../../shared/contracts/designBlueprint.schema";
import type { UserBrief } from "../../shared/contracts/userBrief.schema";
import { buildFallbackContentPlanForBrief } from "../../../agents/contentStrategist/fallback";

/**
 * Derive a ContentPlan for body composer from a locked Design Blueprint.
 * Uses fallback structure and overlays blueprint section purposes.
 */
export function designBlueprintToContentPlan(
  blueprint: DesignBlueprint,
  brief: UserBrief
): ContentPlan {
  const plan = buildFallbackContentPlanForBrief(brief);
  plan.title = blueprint.title ?? plan.title;
  plan.chatSummary =
    blueprint.memorySentence ?? blueprint.chatSummary ?? plan.chatSummary;

  const bodySections = plan.sections.filter((s) => s.band === "body");
  const blueprintBodies = blueprint.sections.filter(
    (s) => s.role !== "hook" && s.role !== "closing" && s.role !== "cta"
  );

  for (let i = 0; i < bodySections.length && i < blueprintBodies.length; i++) {
    const bp = blueprintBodies[i]!;
    bodySections[i]!.purpose = bp.purpose;
    bodySections[i]!.layoutIntent = bp.visualPattern;
  }

  const header = plan.sections.find((s) => s.band === "header");
  const hook = blueprint.sections.find((s) => s.role === "hook");
  if (header && hook) {
    header.purpose = hook.purpose;
    header.layoutIntent = hook.visualPattern;
  }

  return plan;
}
