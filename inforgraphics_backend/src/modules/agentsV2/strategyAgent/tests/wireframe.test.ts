import assert from "node:assert/strict";
import { executeEmitStrategyWireframe } from "../tools/emitStrategyWireframe.tool";
import {
  createStrategyAgentDeps,
  createStrategyToolContext,
} from "../strategyToolContext";
import {
  validateWireframeCss,
  validateWireframeHtml,
} from "../services/validateWireframeDocument";
import { compileWireframeFromSections } from "../services/compileWireframeFromSections";
import {
  enrichWireframeSections,
  validateWireframeSectionRichness,
} from "../services/enrichWireframeSections";

const SAMPLE_SECTIONS = [
  {
    id: "header",
    title: "Title",
    bullets: [
      "Main headline about AI agents",
      "Educational focus for software engineers",
    ],
    layout: "heading" as const,
  },
  {
    id: "body",
    title: "Key points",
    bullets: ["Point one", "Point two", "Point three"],
    layout: "full_width" as const,
  },
];

function testWireframeValidation() {
  const compiled = compileWireframeFromSections(SAMPLE_SECTIONS);
  assert.deepEqual(validateWireframeHtml(compiled.html), []);
  assert.deepEqual(validateWireframeCss(compiled.css), []);
  assert.ok(validateWireframeHtml("<script>alert(1)</script>").length > 0);
  assert.ok(validateWireframeHtml("<div>No root</div>").length > 0);
  console.log("✓ wireframe document validation");
}

function testCompileWireframeFromSections() {
  const sections = [
    {
      id: "opening",
      title: "AI Agents: Accelerating Software Delivery",
      bullets: [
        "Problem framing: bottlenecks in build, test, deployment cycles",
        "Why agents help: automation and rapid prototyping",
      ],
      layout: "heading" as const,
    },
    {
      id: "capabilities",
      title: "Capabilities Across the Lifecycle",
      bullets: ["Code synthesis", "Testing & QA", "Deployment & ops", "Planning"],
      layout: "two_column" as const,
      columns: [
        { bullets: ["Code synthesis", "Automated reviews"] },
        { bullets: ["Test generation", "Deployment automation"] },
      ],
    },
    {
      id: "workflows",
      title: "Typical Educational Workflows",
      bullets: ["Idea to MVP", "CI/CD reinforcement"],
      layout: "two_column" as const,
      columns: [
        { bullets: ["Idea → MVP", "Rapid prototyping"] },
        { bullets: ["CI/CD integration", "Deployment health checks"] },
      ],
    },
  ];

  const { html } = compileWireframeFromSections(sections);
  assert.ok(html.includes("grid-two"), "expected two-column grids");
  assert.ok(html.includes("Problem framing"), "expected opening bullets in header");
  assert.ok(html.includes("Code synthesis"), "expected column bullets");
  assert.ok(html.includes("CI/CD integration"), "expected second section column bullets");
  assert.equal((html.match(/grid-two/g) ?? []).length, 2, "expected 2 two-column rows");
  console.log("✓ compileWireframeFromSections");
}

function testSparseSectionsRejected() {
  const sparse = [
    {
      id: "h",
      title: "Intro",
      bullets: ["One only"],
      layout: "heading" as const,
    },
    {
      id: "workflows",
      title: "Core Workflows",
      bullets: [],
      layout: "two_column" as const,
      columns: [
        { label: "Left: Planning & Coding", bullets: [] },
        { label: "Right: Testing", bullets: [] },
      ],
    },
  ];
  const enriched = enrichWireframeSections(sparse);
  const errors = validateWireframeSectionRichness(enriched);
  assert.ok(errors.length > 0, "label-only columns should fail validation");
  console.log("✓ sparse wireframe sections rejected");
}

function testEmitStrategyWireframeTool() {
  const events: Array<{ type: string; sections?: unknown[]; html?: string }> = [];
  const toolContext = createStrategyToolContext({
    requestId: "test-wireframe",
    userBrief: { topic: "Test" },
    emit: (ev) => events.push(ev),
  });
  const deps = createStrategyAgentDeps(toolContext);

  const result = executeEmitStrategyWireframe(
    {
      sections: SAMPLE_SECTIONS,
      title: "Test wireframe",
    },
    deps
  );

  assert.equal(result.ok, true);
  assert.equal(toolContext.agreementSections.length, 2);
  assert.ok(toolContext.wireframeDocument?.html.includes("wireframe-root"));
  assert.ok(toolContext.wireframeDocument?.html.includes("Point one"));
  assert.equal(events[0]?.type, "strategy.wireframe.ready");
  assert.ok(events[0]?.html?.includes("Point two"));
  console.log("✓ emit_strategy_wireframe tool");
}

export function runWireframeTests() {
  testWireframeValidation();
  testCompileWireframeFromSections();
  testSparseSectionsRejected();
  testEmitStrategyWireframeTool();
}
