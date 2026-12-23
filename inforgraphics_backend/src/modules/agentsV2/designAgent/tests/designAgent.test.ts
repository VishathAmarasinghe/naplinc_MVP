import assert from "node:assert/strict";
import { buildDesignHandoff, buildProjectSummary } from "../services/buildDesignHandoff";
import { extractDesignDocument } from "../services/extractDesignDocument";
import { validateDesignHtml } from "../services/validateDesignHtml";
import { sectionsToDraftBlueprint } from "../services/sectionsToDraftBlueprint";
import { buildFallbackDesignBlueprint } from "../../strategyAgent/fallback/buildFallbackDesignBlueprint";
import { buildFallbackSemanticSpec } from "../../strategyAgent/fallback/fallbackFromRoute";
import { routeBrief } from "../../intentRouter/briefRouter";

const SAMPLE_SECTIONS = [
  {
    id: "opening",
    title: "AI Agents in Delivery",
    bullets: ["Educational overview", "For software engineers"],
    layout: "heading" as const,
  },
  {
    id: "workflows",
    title: "Core Workflows",
    bullets: ["Planning", "Testing"],
    layout: "two_column" as const,
    columns: [
      { label: "Planning", bullets: ["Ticket drafts", "Code review assist"] },
      { label: "Testing", bullets: ["Test generation", "CI triage"] },
    ],
  },
  {
    id: "closing",
    title: "Takeaways",
    bullets: ["Measure adoption", "Start with one workflow"],
    layout: "footer" as const,
  },
];

function testBuildProjectSummary() {
  const brief = {
    topic: "AI agents for engineers",
    audience: "Software engineers",
    canvasPreset: "linkedin_4_5" as const,
  };
  const route = routeBrief(brief);
  const blueprint = buildFallbackDesignBlueprint(brief, route);
  const summary = buildProjectSummary({
    brief,
    gatheredContext: { goal: "Educate", audience: "Engineers" },
    blueprint,
    agreementSections: SAMPLE_SECTIONS,
  });
  assert.ok(summary.includes("AI agents"));
  assert.ok(summary.includes("Core Workflows"));
  console.log("✓ buildProjectSummary");
}

function testSectionsToDraftBlueprint() {
  const brief = {
    topic: "AI agents",
    canvasPreset: "linkedin_4_5" as const,
  };
  const route = routeBrief(brief);
  const draft = sectionsToDraftBlueprint(SAMPLE_SECTIONS, brief, route);
  assert.equal(draft.sections.length, 3);
  assert.equal(draft.narrativeFlow.length, 3);
  console.log("✓ sectionsToDraftBlueprint");
}

function testExtractDesignDocument() {
  const raw = `<process>Planning grid</process><answer><!DOCTYPE html><html><head><style>.canvas{width:1080px;height:1350px;}</style></head><body><div class="canvas"><h1>Test</h1></div></body></html></answer>`;
  const doc = extractDesignDocument(raw);
  assert.ok(doc.html.includes("canvas"));
  assert.ok(doc.css.includes("1080px"));
  console.log("✓ extractDesignDocument");
}

function testValidateDesignHtml() {
  const ok = validateDesignHtml({
    html: '<div class="canvas"><p>Hi</p></div>',
    css: ".canvas { width: 1080px; height: 1350px; }",
    widthPx: 1080,
    heightPx: 1350,
  });
  assert.equal(ok.ok, true);

  const bad = validateDesignHtml({
    html: "<div>No canvas</div>",
    css: "",
  });
  assert.equal(bad.ok, false);
  console.log("✓ validateDesignHtml");
}

function testBuildDesignHandoff() {
  const brief = {
    topic: "AI agents",
    canvasPreset: "linkedin_4_5" as const,
  };
  const route = routeBrief(brief);
  const blueprint = sectionsToDraftBlueprint(SAMPLE_SECTIONS, brief, route);
  const semanticSpec = buildFallbackSemanticSpec(brief, route);
  const handoff = buildDesignHandoff({
    brief,
    gatheredContext: {},
    agreementSections: SAMPLE_SECTIONS,
    wireframeDocument: {
      sections: SAMPLE_SECTIONS,
      html: '<div class="wireframe-root"></div>',
      css: ".wireframe-root{}",
      title: "Test",
    },
    blueprint,
    semanticSpec,
  });
  assert.equal(handoff.canvas.widthPx, 1080);
  assert.ok(handoff.projectSummary.length > 20);
  console.log("✓ buildDesignHandoff");
}

export function runDesignAgentTests() {
  testBuildProjectSummary();
  testSectionsToDraftBlueprint();
  testExtractDesignDocument();
  testValidateDesignHtml();
  testBuildDesignHandoff();
}
