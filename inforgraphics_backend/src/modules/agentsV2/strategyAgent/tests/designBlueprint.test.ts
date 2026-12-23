import assert from "node:assert/strict";
import { buildFallbackContentPlanForBrief } from "../../../agents/contentStrategist/fallback";
import { designBlueprintSchema } from "../../shared/contracts/designBlueprint.schema";
import { semanticLayoutSpecSchema } from "../../shared/contracts/semanticLayoutSpec.schema";
import { routeBrief } from "../../intentRouter/briefRouter";
import { buildFallbackDesignBlueprint } from "../fallback/buildFallbackDesignBlueprint";
import { contentPlanToDesignBlueprint } from "../services/contentPlanToDesignBlueprint";
import {
  blueprintToSemanticSpec,
  parseLayoutPatternIdFromNotes,
  parseVisualPatternFromNotes,
} from "../services/blueprintToSemanticSpec";
import { validateSpecVariety } from "../services/specVarietyValidation";

export async function testDesignBlueprintSchema() {
  const brief = {
    topic: "7 stages of startup growth",
    audience: "Founders",
    bullets: ["Idea", "MVP", "PMF", "Scale"],
    canvasPreset: "linkedin_4_5" as const,
  };
  const route = routeBrief(brief);
  const blueprint = buildFallbackDesignBlueprint(brief, route);
  const parsed = designBlueprintSchema.parse(blueprint);
  assert.equal(parsed.version, 1);
  assert.ok(parsed.sections.every((s) => s.visualPattern));
  assert.ok(parsed.sections.every((s) => s.layoutRules.length > 0));
  console.log("✓ designBlueprint schema (fallback)");
}

export async function testContentPlanToDesignBlueprint() {
  const brief = {
    topic: "Claude Skills Every Founder Needs",
    audience: "Founders",
    canvasPreset: "linkedin_4_5" as const,
  };
  const plan = buildFallbackContentPlanForBrief(brief);
  const route = routeBrief(brief);
  const blueprint = contentPlanToDesignBlueprint(plan, brief, route);

  assert.equal(blueprint.title, plan.title);
  assert.ok(blueprint.narrativeFlow.length >= 3);
  const comparison = blueprint.sections.find(
    (s) => s.visualPattern === "two_column_comparison"
  );
  assert.ok(comparison, "expected comparison pattern from fallback plan body_compare");
  console.log("✓ contentPlanToDesignBlueprint");
}

export async function testBlueprintToSemanticSpec() {
  const brief = {
    topic: "Top product features for SaaS teams",
    audience: "Operators",
    bullets: ["Fast", "Secure", "Simple", "Affordable"],
    canvasPreset: "linkedin_1_1" as const,
  };
  const route = routeBrief(brief);
  const blueprint = buildFallbackDesignBlueprint(brief, route);
  const plan = buildFallbackContentPlanForBrief(brief);
  const spec = blueprintToSemanticSpec(blueprint, {
    contentPlan: plan,
    intentRoute: route,
    brief,
  });

  const parsed = semanticLayoutSpecSchema.parse(spec);
  assert.ok(parsed.sections.length >= 2);

  const notes = parsed.sections[0]?.notesForAgent2 ?? "";
  assert.ok(parseVisualPatternFromNotes(notes));
  assert.ok(parseLayoutPatternIdFromNotes(notes));

  const varietyErrors = validateSpecVariety(parsed);
  assert.equal(
    varietyErrors.length,
    0,
    `variety errors: ${varietyErrors.join("; ")}`
  );
  console.log("✓ blueprintToSemanticSpec + variety");
}

export async function testStrategyAgentNodeFallback() {
  const { strategyAgentNode } = await import("../nodes/strategyAgent.node");
  const { intentRouterNode } = await import("../../intentRouter/intentRouter.node");
  const { createInitialPipelineState } = await import("../runStrategyPipeline");

  let state = createInitialPipelineState(
    {
      topic: "Why startups fail",
      bullets: ["Cash flow", "Market fit", "Team"],
      canvasPreset: "linkedin_4_5",
    },
    "strategy-agent-fallback-test"
  );
  state = { ...state, ...(await intentRouterNode(state)) };
  const events: string[] = [];
  const update = await strategyAgentNode(state, {
    configurable: {
      toolContext: (
        await import("../strategyToolContext")
      ).createStrategyToolContext({
        requestId: state.requestId,
        userBrief: state.userBrief,
        intentRoute: state.intentRoute,
        emit: (ev) => events.push(ev.type),
      }),
    },
  });

  assert.ok(update.designBlueprint);
  assert.ok(update.semanticSpec);
  assert.equal(update.designBlueprint?.version, 1);
  assert.ok(events.includes("blueprint.complete"));
  assert.ok(events.includes("strategy.complete"));
  console.log("✓ strategyAgentNode deterministic fallback");
}

export async function testFinalizeBlueprintFromDrafts() {
  const { executeFinalizeDesignBlueprint } = await import(
    "../tools/finalizeDesignBlueprint.tool"
  );
  const { createStrategyToolContext } = await import("../strategyToolContext");
  const { routeBrief } = await import("../../intentRouter/briefRouter");

  const brief = {
    topic: "Launch metrics",
    audience: "Founders",
    canvasPreset: "linkedin_1_1" as const,
  };
  const route = routeBrief(brief);
  const ctx = createStrategyToolContext({
    requestId: "finalize-test",
    userBrief: brief,
    intentRoute: route,
    emit: () => {},
  });

  ctx.draftBlueprintSections = {
    hook: {
      id: "hook",
      role: "hook",
      purpose: "Hook attention",
      visualPattern: "hero_statement",
      priority: "critical",
      densityTarget: "low",
      components: [{ type: "hero_statement", count: 1, structure: ["bold_claim"] }],
      layoutRules: ["center aligned"],
    },
    proof: {
      id: "proof",
      role: "proof",
      purpose: "Show proof",
      visualPattern: "grid_cards",
      priority: "high",
      densityTarget: "medium",
      components: [
        { type: "feature", count: 3, structure: ["title", "description"] },
      ],
      layoutRules: ["equal card widths"],
    },
    closing: {
      id: "closing",
      role: "closing",
      purpose: "CTA",
      visualPattern: "footer_cta",
      priority: "medium",
      densityTarget: "low",
      components: [{ type: "footer_cta", count: 1, structure: ["cta_line"] }],
      layoutRules: ["full width"],
    },
  };

  const result = await executeFinalizeDesignBlueprint(
    {
      title: brief.topic,
      archetypeId: route.archetypeId,
      narrativeFlow: ["hook", "proof", "closing"],
      sections: Object.values(ctx.draftBlueprintSections),
    },
    { toolContext: ctx }
  );

  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.blueprint.sections.length, 3);
    assert.ok(ctx.finalizedSpec);
  }
  console.log("✓ finalize_design_blueprint from drafts");
}

export async function testFeatureListFallbackVariety() {
  const brief = {
    topic: "Why startups fail",
    audience: "Founders",
    bullets: ["Cash flow", "No market need", "Team issues"],
    canvasPreset: "linkedin_4_5" as const,
  };
  const route = routeBrief(brief);
  assert.equal(route.archetypeId, "feature_list");
  const blueprint = buildFallbackDesignBlueprint(brief, route);
  const spec = blueprintToSemanticSpec(blueprint, { intentRoute: route, brief });
  const varietyErrors = validateSpecVariety(spec);
  assert.equal(varietyErrors.length, 0, varietyErrors.join("; "));
  console.log("✓ feature_list fallback passes variety via blueprint");
}
