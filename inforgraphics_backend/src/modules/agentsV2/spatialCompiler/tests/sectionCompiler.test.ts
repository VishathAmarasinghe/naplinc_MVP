import assert from "node:assert/strict";
import { buildFallbackSemanticSpec } from "../../strategyAgent/fallback/fallbackFromRoute";
import { routeBrief } from "../../intentRouter/briefRouter";
import { planLayoutFromSpec } from "../../layoutPlanner/planLayoutFromSpec";
import { planRootZones } from "../../layoutPlanner/lib/ruleEngine/planRootZones";
import { buildFallbackSpatialDecisions } from "../../layoutPlanner/lib/fallbackFromBlueprint";
import { mergeWithSpecSections } from "../../layoutPlanner/lib/ruleEngine/mergeWithBlueprint";
import { applyPatch } from "../../patchEngine/applyPatch";
import { createLayoutScaffoldFromSpec } from "../../patchEngine/createLayoutScaffold";
import { planSectionCompileJobs } from "../input/planSectionCompileJobs";
import { compileFromBlueprint } from "../runCompileFromBlueprint";
import { compileSectionFallback } from "../lib/deterministic/compileSectionFallback";
import { buildSectionCompilePayload } from "../input/planSectionCompileJobs";
import { validateAndRecoverSection, validateSectionLayoutNode } from "../lib/sectionValidator";
import { finalizeSectionForCanvas } from "../lib/sectionPlacement";

export function testDynamicSectionIdsInFallback() {
  const route = routeBrief({ topic: "AI reduces design time by 10x" });
  const spec = buildFallbackSemanticSpec({ topic: "AI reduces design time by 10x" }, route);
  assert.ok(spec.sections.every((s) => !["hero", "footer"].includes(s.id)));
  assert.ok(spec.sections.some((s) => s.id === "opening"));
  console.log("✓ dynamic section ids in fallback spec");
}

export function testPlanRootZonesDynamic() {
  const route = routeBrief({ topic: "Launch metrics" });
  const spec = buildFallbackSemanticSpec({ topic: "Launch metrics" }, route);
  const draft = buildFallbackSpatialDecisions(spec);
  const merged = mergeWithSpecSections(spec, draft.sections);
  const placements = planRootZones(spec, merged);
  assert.equal(placements[0]!.rowStart, 1);
  assert.equal(placements.length, spec.sections.length);
  console.log("✓ planRootZones dynamic sections");
}

export function testPlanSectionCompileJobs() {
  const route = routeBrief({ topic: "Metrics launch" });
  const spec = buildFallbackSemanticSpec({ topic: "Metrics launch" }, route);
  const blueprint = planLayoutFromSpec(spec, route);
  const jobs = planSectionCompileJobs(spec, blueprint);
  assert.ok(jobs.some((j) => j.kind === "root_section"));
  console.log("✓ planSectionCompileJobs");
}

export function testRootPlacementPreservesRowSpan() {
  const route = routeBrief({ topic: "AI reduces design time by 10x" });
  const spec = buildFallbackSemanticSpec(
    { topic: "AI reduces design time by 10x" },
    route
  );
  const blueprint = planLayoutFromSpec(spec, route);
  const proofZone = blueprint.zones.find((z) => z.sectionId.includes("proof"));
  assert.ok(proofZone, "expected proof zone");
  const job = planSectionCompileJobs(spec, blueprint).find(
    (j) => j.sectionId === proofZone!.sectionId
  );
  assert.ok(job, "expected proof compile job");
  const payload = buildSectionCompilePayload(spec, job!);
  assert.equal(payload.rootPlacement?.rowSpan, proofZone!.rowSpan);

  const node = compileSectionFallback(payload);
  const checked = validateAndRecoverSection(node, payload);
  const canvasNode = finalizeSectionForCanvas(checked.node, payload);

  assert.equal(
    canvasNode.grid?.rowSpan,
    proofZone!.rowSpan,
    "blueprint rowSpan must survive validation"
  );
  assert.equal(canvasNode.grid?.rowStart, proofZone!.rowStart);
  console.log("✓ root placement preserves blueprint rowSpan");
}

export function testHeroBodyAsSubtitle() {
  const route = routeBrief({ topic: "Hero body subtitle" });
  const spec = buildFallbackSemanticSpec({ topic: "Hero body subtitle" }, route);
  const hero = spec.sections[0]!;
  hero.blocks = [
    { type: "text", role: "title", content: "Main Title" },
    {
      type: "text",
      role: "body",
      content: "Supporting line from strategist body role.",
    },
  ];
  const blueprint = planLayoutFromSpec(spec, route);
  const job = planSectionCompileJobs(spec, blueprint).find((j) => j.priority === 1);
  assert.ok(job);
  const payload = buildSectionCompilePayload(spec, job!);
  const node = compileSectionFallback(payload);
  const subtitle = node.children?.find((c) => c.id.endsWith("-subtitle"));
  assert.ok(subtitle, "hero should render body text as subtitle");
  console.log("✓ hero body role renders as subtitle");
}

export function testFeatureIconFromIconQuery() {
  const route = routeBrief({ topic: "Feature icons" });
  const spec = buildFallbackSemanticSpec({ topic: "Feature icons" }, route);
  spec.icons = {
    speed: { prefix: "material-symbols", name: "speed" },
  };
  const proof = spec.sections.find((s) => s.narrativeRole === "proof");
  assert.ok(proof);
  proof!.blocks = [
    { type: "feature", content: "Fast delivery", iconQuery: "speed" },
  ];
  const blueprint = planLayoutFromSpec(spec, route);
  const job = planSectionCompileJobs(spec, blueprint).find(
    (j) => j.layoutPatternId === "features_row_icons"
  );
  assert.ok(job);
  const payload = buildSectionCompilePayload(spec, job!);
  const node = compileSectionFallback(payload);
  const card = node.children?.[0];
  const iconChild = card?.children?.find((c) => c.component?.kind === "icon");
  const icon = iconChild?.component?.icon as { name?: string } | undefined;
  assert.equal(icon?.name, "speed");
  console.log("✓ feature iconQuery resolves from spec.icons");
}

export function testStatCardValidation() {
  const route = routeBrief({ topic: "Metrics launch 10x" });
  const spec = buildFallbackSemanticSpec({ topic: "Metrics launch 10x" }, route);
  const blueprint = planLayoutFromSpec(spec, route);
  const kpiJob = planSectionCompileJobs(spec, blueprint).find(
    (j) => j.layoutPatternId === "stats_row_cards"
  );
  assert.ok(kpiJob, "expected stats_row_cards nested job");
  const payload = buildSectionCompilePayload(spec, kpiJob!);
  const node = compileSectionFallback(payload);
  const result = validateSectionLayoutNode(node, payload);
  assert.equal(result.valid, true, result.errors.map((e) => e.message).join("; "));
  console.log("✓ stat-card section validation");
}

export function testPatchMerge() {
  const route = routeBrief({ topic: "Patch test" });
  const spec = buildFallbackSemanticSpec({ topic: "Patch test" }, route);
  let doc = createLayoutScaffoldFromSpec(spec);
  const job = {
    partId: "section:opening",
    sectionId: "opening",
    kind: "root_section" as const,
    priority: 1,
    zone: planLayoutFromSpec(spec, route).zones[0]!,
    layoutPatternId: "hero_title_subtitle_stats",
    blocks: spec.sections[0]!.blocks,
  };
  const payload = buildSectionCompilePayload(spec, job);
  const node = compileSectionFallback(payload);
  doc = applyPatch(doc, {
    op: "insert_section",
    version: 1,
    target: "root",
    section: node as unknown as Record<string, unknown>,
  });
  assert.ok(doc.root.children?.length);
  console.log("✓ patch merge insert_section");
}

export async function testCompileIntegration() {
  const route = routeBrief({ topic: "Compile integration" });
  const spec = buildFallbackSemanticSpec({ topic: "Compile integration" }, route);
  const blueprint = planLayoutFromSpec(spec, route);
  const result = await compileFromBlueprint(spec, blueprint);
  assert.ok(result.layout.root.children?.length);
  assert.ok(result.completedParts.length >= 1);
  console.log("✓ compile integration smoke");
}

export async function testCompileStreamOrder() {
  const events: string[] = [];
  const route = routeBrief({ topic: "Stream compile" });
  const spec = buildFallbackSemanticSpec({ topic: "Stream compile" }, route);
  const blueprint = planLayoutFromSpec(spec, route);
  await compileFromBlueprint(spec, blueprint, (ev) => events.push(ev.type));
  const scaffoldIdx = events.indexOf("layout.scaffold.ready");
  const validationIdx = events.indexOf("layout.validation.started");
  const docIdx = events.indexOf("layout.document.ready");
  assert.ok(scaffoldIdx >= 0);
  assert.ok(validationIdx >= 0);
  assert.ok(docIdx > validationIdx);
  console.log("✓ compile stream event order");
}
