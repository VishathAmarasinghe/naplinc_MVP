import assert from "node:assert/strict";
import { routeBrief } from "../../intentRouter/briefRouter";
import { buildFallbackSemanticSpec } from "../../strategyAgent/fallback/fallbackFromRoute";
import { planLayoutFromSpec } from "../planLayoutFromSpec";
import { spatialBlueprintSchema } from "../schemas/spatialBlueprint.schema";
import { planLayoutFromRequest } from "../streamLayoutPipeline";

export async function testBlueprintGeneratorFallback() {
  const route = routeBrief({ topic: "Launch metrics" });
  const spec = buildFallbackSemanticSpec({ topic: "Launch metrics" }, route);
  const blueprint = planLayoutFromSpec(spec, route, null);

  const parsed = spatialBlueprintSchema.parse(blueprint);
  assert.equal(parsed.meta.plannedBy, "deterministic_fallback");
  assert.equal(parsed.zones.length, spec.sections.length);
  assert.equal(parsed.meta.rowBudgetSum, 24);
  console.log("✓ blueprintGenerator deterministic fallback");
}

export async function testLayoutStreamEventOrder() {
  const route = routeBrief({ topic: "Stream layout test" });
  const spec = buildFallbackSemanticSpec({ topic: "Stream layout test" }, route);
  const events: string[] = [];

  await planLayoutFromRequest(
    { spec, intentRoute: route },
    {
      send: (ev) => events.push(ev.type),
    }
  );

  const draftIdx = events.indexOf("layout.zone.draft");
  const readyIdx = events.indexOf("layout.plan.ready");
  assert.ok(draftIdx >= 0);
  assert.ok(readyIdx > draftIdx);
  console.log("✓ layout stream event order (draft before ready)");
}

export async function testPipelinePlanSmoke() {
  const { intentRouterNode } = await import("../../intentRouter/intentRouter.node");
  const { strategyAgentNode } = await import("../../strategyAgent/nodes/strategyAgent.node");
  const { fallbackSpecNode } = await import("../../strategyAgent/nodes/fallbackSpec.node");
  const { layoutPlannerNode } = await import("../nodes/layoutPlanner.node");
  const { createInitialPipelineState } = await import(
    "../../strategyAgent/runStrategyPipeline"
  );

  let state = createInitialPipelineState(
    {
      topic: "Infographic pipeline smoke test",
      bullets: ["Point A", "Point B"],
    },
    "layout-smoke-test"
  );

  state = { ...state, ...(await intentRouterNode(state)) };
  state = { ...state, ...(await strategyAgentNode(state)) };
  if (!state.semanticSpec) {
    state = { ...state, ...(await fallbackSpecNode(state)) };
  }
  state = { ...state, ...(await layoutPlannerNode(state)) };

  assert.ok(state.semanticSpec);
  assert.ok(state.layoutPlan);
  assert.equal(state.layoutPlan.version, 1);
  assert.ok(state.layoutPlan.zones.length >= 2);
  console.log("✓ pipeline plan smoke (brief → spec → blueprint)");
}
