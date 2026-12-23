import assert from "node:assert/strict";
import {
  detectStoryArchetype,
  routeBrief,
} from "../intentRouter/briefRouter";
import { semanticLayoutSpecSchema } from "../shared/contracts/semanticLayoutSpec.schema";
import { buildFallbackSemanticSpec } from "../strategyAgent/fallback/fallbackFromRoute";
import { validateSpecVariety } from "../strategyAgent/services/specVarietyValidation";
import {
  testCompileIntegration,
  testCompileStreamOrder,
  testDynamicSectionIdsInFallback,
  testPatchMerge,
  testPlanRootZonesDynamic,
  testPlanSectionCompileJobs,
  testStatCardValidation,
  testRootPlacementPreservesRowSpan,
  testHeroBodyAsSubtitle,
  testFeatureIconFromIconQuery,
} from "../spatialCompiler/tests/sectionCompiler.test";
import {
  testPlanRootZonesDynamicCursor,
  testNormalizeRowBudget,
} from "../layoutPlanner/tests/planRootZones.test";
import {
  testNestedZonesKpiRow,
  testInvalidNestedZoneClamped,
  testPatternGuardrail,
} from "../layoutPlanner/tests/validateNestedZones.test";
import {
  testBlueprintGeneratorFallback,
  testLayoutStreamEventOrder,
  testPipelinePlanSmoke,
} from "../layoutPlanner/tests/blueprintGenerator.test";
import {
  testAutoRecoverClamp,
  testGridOverflowStructured,
  testInvalidNodeTree,
  testOverlapStructured,
  testStatCardContract,
  testValidStatSection,
} from "../validatorEngine/tests/validatorEngine.test";
import {
  testBuildSpecFromDraftSections,
  testMergeDraftSectionsIntoNormalizedAddsMissing,
  testMergeDraftSectionsWinsOnSparseFinalize,
} from "../strategyAgent/tests/specNormalize.test";
import {
  testBlueprintToSemanticSpec,
  testContentPlanToDesignBlueprint,
  testDesignBlueprintSchema,
  testFeatureListFallbackVariety,
  testFinalizeBlueprintFromDrafts,
  testStrategyAgentNodeFallback,
} from "../strategyAgent/tests/designBlueprint.test";

async function testBriefRouterArchetypes() {
  assert.equal(
    detectStoryArchetype({ topic: "Product A vs Product B comparison" }),
    "comparison_split"
  );
  assert.equal(
    detectStoryArchetype({
      topic: "Course syllabus",
      bullets: ["Mod 1", "Mod 2", "Mod 3", "Mod 4"],
    }),
    "syllabus_breakdown"
  );
  assert.equal(
    detectStoryArchetype({
      topic: "Top features",
      bullets: ["Fast", "Secure", "Simple"],
    }),
    "feature_list"
  );

  const route = routeBrief({ topic: "AI reduces design time by 10x" });
  assert.equal(route.archetypeId, "announcement_stats");
  assert.ok(route.sectionBlueprint.length === 0);
  console.log("✓ briefRouter archetypes");
}

function testSemanticSpecSchema() {
  const route = routeBrief({ topic: "Launch metrics" });
  const spec = buildFallbackSemanticSpec({ topic: "Launch metrics" }, route);
  const parsed = semanticLayoutSpecSchema.parse(spec);
  assert.equal(parsed.version, 2);
  assert.ok(parsed.sections.length >= 2);
  assert.ok(parsed.priorityOrder.length >= 2);

  assert.throws(() =>
    semanticLayoutSpecSchema.parse({
      ...spec,
      sections: [{ id: "only", purpose: "x", narrativeRole: "hook", rowSpanHint: 5, blocks: [] }],
    })
  );

  console.log("✓ semanticLayoutSpec schema");
}

function testSpecVarietyValidation() {
  const route = routeBrief({
    topic: "Features",
    bullets: ["A", "B", "C"],
  });
  const spec = buildFallbackSemanticSpec(
    { topic: "Features", bullets: ["A", "B", "C"] },
    route
  );
  const errors = validateSpecVariety(spec);
  assert.equal(errors.length, 0);
  console.log("✓ spec variety validation");
}

async function testRunPipelineFallback() {
  const { fallbackSpecNode } = await import("../strategyAgent/nodes/fallbackSpec.node");
  const { intentRouterNode } = await import("../intentRouter/intentRouter.node");
  const { createInitialPipelineState } = await import(
    "../strategyAgent/runStrategyPipeline"
  );

  let state = createInitialPipelineState(
    { topic: "Test infographic topic", bullets: ["Point 1", "Point 2"] },
    "test-request"
  );
  state = { ...state, ...(await intentRouterNode(state)) };
  state = { ...state, ...(await fallbackSpecNode(state)) };

  assert.ok(state.semanticSpec);
  assert.equal(state.semanticSpec?.version, 2);
  assert.equal(state.usedFallback, true);
  console.log("✓ runStrategyPipeline fallback");
}

async function testStreamEventOrder() {
  const events: string[] = [];
  const { streamStrategyPipeline } = await import("../strategyAgent/streamStrategyPipeline");

  await streamStrategyPipeline({
    brief: { topic: "Streaming test topic" },
    send: (ev) => events.push(ev.type),
  });

  assert.equal(events[0], "run_started");
  assert.ok(events.includes("intent.routed"));
  assert.ok(events.includes("blueprint.complete"));
  assert.ok(events.includes("strategy.complete"));
  assert.equal(events[events.length - 1], "run_finished");
  console.log("✓ stream event order");
}

async function main() {
  await testBriefRouterArchetypes();
  testSemanticSpecSchema();
  await testDesignBlueprintSchema();
  await testContentPlanToDesignBlueprint();
  await testBlueprintToSemanticSpec();
  await testFeatureListFallbackVariety();
  await testStrategyAgentNodeFallback();
  await testFinalizeBlueprintFromDrafts();
  testSpecVarietyValidation();
  testMergeDraftSectionsWinsOnSparseFinalize();
  testMergeDraftSectionsIntoNormalizedAddsMissing();
  await testBuildSpecFromDraftSections();
  await testRunPipelineFallback();
  await testStreamEventOrder();
  const { runStrategyInterviewTests } = await import(
    "../strategyAgent/tests/strategyInterview.test"
  );
  await runStrategyInterviewTests();
  const { runStrategyTurnOutcomeTests } = await import(
    "../strategyAgent/tests/strategyTurnOutcome.test"
  );
  runStrategyTurnOutcomeTests();
  const { runWireframeTests } = await import("../strategyAgent/tests/wireframe.test");
  runWireframeTests();
  const { runDesignAgentTests } = await import("../designAgent/tests/designAgent.test");
  runDesignAgentTests();
  testDynamicSectionIdsInFallback();
  testPlanRootZonesDynamicCursor();
  testNormalizeRowBudget();
  testNestedZonesKpiRow();
  testInvalidNestedZoneClamped();
  testPatternGuardrail();
  testPlanRootZonesDynamic();
  testPlanSectionCompileJobs();
  testRootPlacementPreservesRowSpan();
  testHeroBodyAsSubtitle();
  testFeatureIconFromIconQuery();
  testStatCardValidation();
  testGridOverflowStructured();
  testOverlapStructured();
  testStatCardContract();
  testInvalidNodeTree();
  testAutoRecoverClamp();
  testValidStatSection();
  testPatchMerge();
  await testBlueprintGeneratorFallback();
  await testLayoutStreamEventOrder();
  await testPipelinePlanSmoke();
  await testCompileIntegration();
  await testCompileStreamOrder();
  console.log("\nAll agentsV2 tests passed.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
