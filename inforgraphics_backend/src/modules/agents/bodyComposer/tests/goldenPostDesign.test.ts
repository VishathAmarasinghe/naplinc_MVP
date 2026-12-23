import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildFallbackContentPlan } from "../../contentStrategist/fallbackContentPlan";
import { buildFallbackPostDesign } from "../lib/fallbackPostDesign";
import { validateBodyHtml } from "../lib/validateBodyHtml";
import { composePostDocument } from "../../../templates/composePostDocument";
import { postDesignSpecSchema } from "../schemas/postDesignSpec.schema";

type GoldenFixture = {
  brief: { topic: string; canvasPreset?: string };
  contentPlan: { minBodySections: number; requiredBands: string[] };
  postDesign: {
    requiredHtmlPatterns: string[];
    requiredCssPatterns: string[];
    headerIdPrefix: string;
    footerIdPrefix: string;
    minBodyRows: number;
  };
};

function loadFixture(): GoldenFixture {
  const path = join(
    process.cwd(),
    "fixtures/post-design/sparse-brief-structure.json"
  );
  return JSON.parse(readFileSync(path, "utf8")) as GoldenFixture;
}

function testSparseBriefToContentPlan() {
  const fixture = loadFixture();
  const plan = buildFallbackContentPlan({
    topic: fixture.brief.topic,
    canvasPreset: (fixture.brief.canvasPreset ?? "linkedin_1_1") as
      | "linkedin_1_1"
      | "linkedin_4_5",
  });

  assert.equal(plan.schemaVersion, 2);
  assert.ok(plan.sections.length >= fixture.contentPlan.minBodySections + 2);

  for (const band of fixture.contentPlan.requiredBands) {
    assert.ok(
      plan.sections.some((s) => s.band === band),
      `missing band ${band}`
    );
  }

  const bodySections = plan.sections.filter((s) => s.band === "body");
  assert.ok(bodySections.length >= fixture.contentPlan.minBodySections);
  for (const section of bodySections) {
    assert.ok(section.layoutIntent.trim().length > 0);
    assert.ok(Object.keys(section.content).length > 0);
  }

  console.log("✓ sparse brief → ContentPlan structure");
}

function testContentPlanToPostDesign() {
  const fixture = loadFixture();
  const plan = buildFallbackContentPlan({
    topic: fixture.brief.topic,
    canvasPreset: "linkedin_1_1",
  });
  const spec = postDesignSpecSchema.parse(buildFallbackPostDesign(plan));

  for (const pattern of fixture.postDesign.requiredHtmlPatterns) {
    assert.ok(
      spec.body.html.includes(pattern),
      `body.html missing pattern: ${pattern}`
    );
  }

  for (const pattern of fixture.postDesign.requiredCssPatterns) {
    assert.ok(
      spec.body.css.includes(pattern),
      `body.css missing pattern: ${pattern}`
    );
  }

  assert.ok(spec.header.templateId.startsWith(fixture.postDesign.headerIdPrefix));
  assert.ok(spec.footer.templateId.startsWith(fixture.postDesign.footerIdPrefix));

  const rowMatches = spec.body.html.match(/body-row/g) ?? [];
  assert.ok(rowMatches.length >= fixture.postDesign.minBodyRows);

  const validation = validateBodyHtml({
    html: spec.body.html,
    css: spec.body.css,
    preset: spec.preset,
  });
  assert.equal(validation.ok, true, validation.errors.join("; "));

  console.log("✓ ContentPlan → PostDesignSpec golden structure");
}

function testComposedArtboard() {
  const plan = buildFallbackContentPlan({
    topic: "Golden compose smoke test",
    canvasPreset: "linkedin_1_1",
  });
  const spec = postDesignSpecSchema.parse(buildFallbackPostDesign(plan));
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
  assert.ok(doc.html.includes("infographic-body"));
  assert.ok(doc.css.includes("infographic-layout"));
  const headerBlock = doc.html.match(/<header\b[\s\S]*?<\/header>/i)?.[0] ?? "";
  assert.ok(
    headerBlock.length > 0 && !headerBlock.includes("infographic-body-seam"),
    "body seam must not nest inside header"
  );
  assert.ok(doc.css.includes(".crd"), "composed css must include card styles");

  console.log("✓ compose_post_document golden artboard");
}

function testRejectsInvalidBody() {
  const result = validateBodyHtml({
    html: "<div>no wrapper</div>",
    css: "color: red;",
    preset: "linkedin_1_1",
  });
  assert.equal(result.ok, false);
  assert.ok(result.errors.length > 0);
  console.log("✓ validate_body_html rejects invalid markup");
}

testSparseBriefToContentPlan();
testContentPlanToPostDesign();
testComposedArtboard();
testRejectsInvalidBody();
console.log("\nAll golden post-design tests passed.");
