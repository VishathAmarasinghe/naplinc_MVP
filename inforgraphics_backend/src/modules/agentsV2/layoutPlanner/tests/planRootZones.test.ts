import assert from "node:assert/strict";
import { routeBrief } from "../../intentRouter/briefRouter";
import { buildFallbackSemanticSpec } from "../../strategyAgent/fallback/fallbackFromRoute";
import { planRootZones } from "../lib/ruleEngine/planRootZones";
import { buildFallbackSpatialDecisions } from "../lib/fallbackFromBlueprint";
import { mergeWithSpecSections } from "../lib/ruleEngine/mergeWithBlueprint";
import { normalizeRowBudget } from "../lib/ruleEngine/normalizeRowBudget";

export function testPlanRootZonesDynamicCursor() {
  const route = routeBrief({ topic: "AI reduces design time by 10x" });
  const spec = buildFallbackSemanticSpec({ topic: "AI reduces design time by 10x" }, route);
  const draft = buildFallbackSpatialDecisions(spec);
  const merged = mergeWithSpecSections(spec, draft.sections);
  const placements = planRootZones(spec, merged);

  assert.equal(placements[0]!.rowStart, 1);
  assert.equal(placements.length, spec.sections.length);
  console.log("✓ planRootZones dynamic cursor");
}

export function testNormalizeRowBudget() {
  const entries = [
    { sectionId: "opening", rowSpan: 16 },
    { sectionId: "closing", rowSpan: 12 },
  ];
  const normalized = normalizeRowBudget(entries, 2);
  const sum = normalized.reduce((s, e) => s + e.rowSpan, 0);
  assert.ok(sum <= 24);
  console.log("✓ normalizeRowBudget scales over-budget hints");
}
