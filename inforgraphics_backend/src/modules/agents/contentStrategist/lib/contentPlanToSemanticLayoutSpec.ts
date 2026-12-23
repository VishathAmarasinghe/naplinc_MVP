import type { SemanticLayoutSpec } from "../../../agentsV2/shared/contracts/semanticLayoutSpec.schema";
import { routeBrief } from "../../../agentsV2/intentRouter/briefRouter";
import { contentPlanToDesignBlueprint } from "../../../agentsV2/strategyAgent/services/contentPlanToDesignBlueprint";
import { blueprintToSemanticSpec } from "../../../agentsV2/strategyAgent/services/blueprintToSemanticSpec";
import { contentToBlocksFromSection } from "../../../agentsV2/strategyAgent/services/contentPlanBlocks";
import type { ContentPlan, ContentPlanSection } from "../schemas/contentPlan.schema";
import type { UserBrief } from "../types";

type SemanticBlock = SemanticLayoutSpec["sections"][number]["blocks"][number];

/**
 * Bridge ContentPlan → DesignBlueprint → SemanticLayoutSpec (Phase 1 contract).
 */
export function contentPlanToSemanticLayoutSpec(
  plan: ContentPlan,
  brief?: UserBrief
): SemanticLayoutSpec {
  const resolvedBrief: UserBrief = brief ?? {
    topic: plan.title,
    canvasPreset: plan.canvasPreset,
  };
  const route = routeBrief(resolvedBrief);
  const blueprint = contentPlanToDesignBlueprint(plan, resolvedBrief, route);
  return blueprintToSemanticSpec(blueprint, {
    contentPlan: plan,
    intentRoute: route,
    brief: resolvedBrief,
  });
}

/** @deprecated Use contentToBlocksFromSection from agentsV2. */
export function contentToBlocks(section: ContentPlanSection): SemanticBlock[] {
  return contentToBlocksFromSection(section);
}
