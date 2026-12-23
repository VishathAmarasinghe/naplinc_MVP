import assert from "node:assert/strict";
import { buildFallbackContentPlan } from "../fallbackContentPlan";
import { contentPlanToStrategistHandoff } from "../lib/contentPlanToHandoff";
import { contentPlanSchema } from "../schemas/contentPlan.schema";
import { strategistHandoffSchema } from "../schemas/strategistHandoff.schema";
import { contentPlanToSemanticLayoutSpec } from "../lib/contentPlanToSemanticLayoutSpec";
import { executeFinalizeContentPlan } from "../tools/finalizeContentPlan.tool";
import { createEmptyRunContext } from "../types";
import { semanticLayoutSpecSchema } from "../../../agentsV2/shared/contracts/semanticLayoutSpec.schema";
import { validateSpecVariety } from "../../../agentsV2/strategyAgent/services/specVarietyValidation";

function testFallbackContentPlan() {
  const plan = buildFallbackContentPlan({
    topic: "LinkedIn algorithm May 2026",
    canvasPreset: "linkedin_1_1",
  });
  const parsed = contentPlanSchema.parse(plan);
  assert.equal(parsed.schemaVersion, 2);
  assert.ok(parsed.sections.some((s) => s.band === "header"));
  assert.ok(parsed.sections.filter((s) => s.band === "body").length >= 2);
  assert.ok(parsed.sections.some((s) => s.band === "footer"));
  console.log("✓ fallback ContentPlan");
}

function testBridgeToHandoff() {
  const plan = buildFallbackContentPlan({ topic: "Test topic" });
  const handoff = strategistHandoffSchema.parse(
    contentPlanToStrategistHandoff(plan)
  );
  assert.equal(handoff.schemaVersion, 1);
  assert.ok(handoff.sections.length >= 3);
  console.log("✓ contentPlanToStrategistHandoff");
}

async function testFinalizeTool() {
  const ctx = createEmptyRunContext({
    topic: "AI design tools",
    canvasPreset: "linkedin_1_1",
  });
  ctx.selectedColorPresetId = "corporate-blue";
  ctx.selectedColorPresetName = "Corporate Blue";
  ctx.selectedFontComboId = "inter-inter";
  ctx.selectedFontComboLabel = "Inter / Inter";

  const result = await executeFinalizeContentPlan(
    buildFallbackContentPlan({
      topic: "AI design tools",
      canvasPreset: "linkedin_1_1",
    }),
    { runContext: ctx }
  );

  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.contentPlan.schemaVersion, 2);
    assert.ok(result.handoff.sections.length >= 3);
  }
  console.log("✓ finalize_content_plan");
}

function testSemanticBridge() {
  const plan = buildFallbackContentPlan({ topic: "Test topic" });
  const spec = semanticLayoutSpecSchema.parse(
    contentPlanToSemanticLayoutSpec(plan, { topic: "Test topic" })
  );
  assert.equal(spec.version, 2);
  assert.ok(spec.sections.length >= 2);
  console.log("✓ contentPlanToSemanticLayoutSpec");
}

function testComparisonSpecVariety() {
  const plan = buildFallbackContentPlan({
    topic: "Remote work vs office work comparison",
    canvasPreset: "linkedin_1_1",
  });

  const spec = semanticLayoutSpecSchema.parse(
    contentPlanToSemanticLayoutSpec(plan, {
      topic: "Remote work vs office work comparison",
    })
  );
  assert.equal(spec.archetypeId, "comparison_split");
  const varietyErrors = validateSpecVariety(spec);
  assert.equal(varietyErrors.length, 0, varietyErrors.join("; "));
  console.log("✓ comparison_split semantic spec passes variety");
}

testFallbackContentPlan();
testBridgeToHandoff();
testSemanticBridge();
testComparisonSpecVariety();
void testFinalizeTool().then(() => {
  console.log("\nAll ContentPlan tests passed.");
});
