/**
 * Canonical ContentPlan (schema v2) for projects API and agents.
 * Legacy grid compile (`layoutEngine/compile`) only supports schema v1 blocks;
 * v2 plans are stored for Agent 2 / iframe pipeline consumption.
 */
export {
  contentPlanSchema,
  contentPlanSectionSchema,
  templateHintsSchema,
  designGuidanceSchema,
  assertNoForbiddenContentPlanKeys,
  FORBIDDEN_CONTENT_PLAN_KEYS,
  type ContentPlan,
  type ContentPlanSection,
} from "../modules/agents/contentStrategist/schemas/contentPlan.schema";
