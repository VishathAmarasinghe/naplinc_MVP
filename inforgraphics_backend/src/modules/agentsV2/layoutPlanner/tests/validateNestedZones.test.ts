import assert from "node:assert/strict";
import { routeBrief } from "../../intentRouter/briefRouter";
import { buildFallbackSemanticSpec } from "../../strategyAgent/fallback/fallbackFromRoute";
import { planLayoutFromSpec } from "../planLayoutFromSpec";
import { mergeWithSpecSections } from "../lib/ruleEngine/mergeWithBlueprint";
import {
  finalizeNestedZones,
  validateNestedZones,
} from "../lib/ruleEngine/validateNestedZones";

export function testNestedZonesKpiRow() {
  const route = routeBrief({ topic: "Launch metrics show 10x growth" });
  const spec = buildFallbackSemanticSpec({ topic: "Launch metrics show 10x growth" }, route);
  const blueprint = planLayoutFromSpec(spec, route);

  const opening = blueprint.zones.find((z) => z.sectionId === "opening");
  assert.ok(opening);
  assert.ok(opening.nestedZones?.length);

  const kpiBand = opening.nestedZones!.find(
    (z) => z.id.includes("kpi") || z.purpose === "proof-row"
  );
  assert.ok(kpiBand, "opening should include kpi-row band when KPI blocks present");
  assert.ok(kpiBand!.rowEnd <= opening.rowSpan);

  const errors = validateNestedZones(opening.nestedZones!, opening.rowSpan);
  assert.equal(errors.length, 0);
  console.log("✓ nested zones kpi-row within section subgrid");
}

export function testInvalidNestedZoneClamped() {
  const parentRowSpan = 14;
  const invalid = finalizeNestedZones(
    [{ id: "overflow-band", purpose: "test", rowStart: 20, rowSpan: 8 }],
    parentRowSpan
  );
  assert.ok(invalid);
  for (const band of invalid) {
    assert.ok(band.rowEnd <= parentRowSpan);
  }
  console.log("✓ invalid nested zones clamped to parent rowSpan");
}

export function testPatternGuardrail() {
  const route = routeBrief({ topic: "Product launch stats" });
  const spec = buildFallbackSemanticSpec({ topic: "Product launch stats" }, route);
  const opening = spec.sections[0]!;
  const merged = mergeWithSpecSections(spec, [
    {
      sectionId: opening.id,
      priority: 1,
      visualWeight: "high",
      layoutPatternId: "not_a_real_pattern",
      rowSpanHint: opening.rowSpanHint,
    },
  ]);

  assert.notEqual(merged[0]!.layoutPatternId, "not_a_real_pattern");
  console.log("✓ pattern guardrail clamps invalid layoutPatternId");
}
