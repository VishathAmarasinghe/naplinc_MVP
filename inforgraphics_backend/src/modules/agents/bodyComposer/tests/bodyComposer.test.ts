import assert from "node:assert/strict";
import { buildFallbackContentPlan } from "../../contentStrategist/fallbackContentPlan";
import { assemblePostDesignFromContentPlan } from "../lib/assemblePostDesignFromContentPlan";
import { buildFallbackPostDesign } from "../lib/fallbackPostDesign";
import { buildFallbackContentPlan } from "../../contentStrategist/fallbackContentPlan";
import { validateBodyHtml } from "../lib/validateBodyHtml";
import { previewCardHtml } from "../../../templates/cards/loadCard";
import { composePostDocument } from "../../../templates/composePostDocument";
import { postDesignSpecSchema } from "../schemas/postDesignSpec.schema";

function testPreviewCard() {
  const result = previewCardHtml("crd-01-stat-list", {
    title: "Test",
    stat_1: "42%",
    stat_1_label: "Growth",
  });
  assert.ok(result.html.includes("crd-preview-wrap"));
  assert.ok(result.css.length > 100);
  console.log("✓ preview_card_html (filesystem)");
}

function testFallbackPostDesign() {
  const plan = buildFallbackContentPlan({
    topic: "LinkedIn algorithm May 2026",
    canvasPreset: "linkedin_1_1",
  });
  const spec = postDesignSpecSchema.parse(buildFallbackPostDesign(plan));
  assert.ok(spec.body.html.includes("infographic-body"));
  assert.ok(spec.body.css.includes("body-row"));
  assert.equal(spec.header.source, "template");
  console.log("✓ buildFallbackPostDesign");
}

function testValidateBody() {
  const plan = buildFallbackContentPlan({ topic: "Test" });
  const spec = buildFallbackPostDesign(plan);
  const result = validateBodyHtml({
    html: spec.body.html,
    css: spec.body.css,
    preset: "linkedin_1_1",
  });
  assert.equal(result.ok, true);
  console.log("✓ validate_body_html");
}

function testComposePost() {
  const plan = buildFallbackContentPlan({ topic: "Compose test" });
  const spec = buildFallbackPostDesign(plan);
  const doc = composePostDocument({
    preset: spec.preset,
    header: {
      templateId: spec.header.templateId,
      slots: spec.header.slots,
    },
    footer: {
      templateId: spec.footer.templateId,
      slots: spec.footer.slots,
    },
    bodyHtml: spec.body.html,
    bodyCss: spec.body.css,
  });
  assert.ok(doc.html.includes("infographic-artboard"));
  assert.ok(doc.html.includes("infographic-body-seam"));
  assert.ok(doc.css.includes("infographic-layout"));
  const headerBlock = doc.html.match(/<header\b[\s\S]*?<\/header>/i)?.[0] ?? "";
  assert.ok(
    headerBlock.length > 0 && !headerBlock.includes("infographic-body-seam"),
    "body seam must not nest inside header"
  );
  assert.ok(doc.css.includes(".crd"), "composed css must include card styles");
  console.log("✓ compose_post_document");
}

function testComparisonTwoColumnAssembly() {
  const plan = buildFallbackContentPlan({
    topic: "Remote work vs office work comparison",
    canvasPreset: "linkedin_1_1",
  });
  const compare = plan.sections.find((s) => s.id === "body_compare");
  assert.ok(compare?.content.leftColumn && compare.content.rightColumn);

  const spec = assemblePostDesignFromContentPlan(plan);
  assert.ok(spec.body.html.includes("body-row--2col"));
  assert.ok(spec.body.html.includes("body_compare_left"));
  assert.ok(spec.body.html.includes("body_compare_right"));
  assert.ok(!spec.body.html.includes(">Left<"));
  assert.ok(!spec.body.html.includes(">Right<"));
  const validation = validateBodyHtml({
    html: spec.body.html,
    css: spec.body.css,
    preset: spec.preset,
  });
  assert.equal(validation.ok, true, validation.errors.join("; "));
  console.log("✓ comparison two-column deterministic assembly");
}

testPreviewCard();
testFallbackPostDesign();
testValidateBody();
testComposePost();
testComparisonTwoColumnAssembly();
console.log("\nAll body composer tests passed.");
