import assert from "node:assert/strict";
import { getAgentCanvasContext } from "../../../../config/agentCanvasContext";
import { executeGetCanvasContext } from "../tools/getCanvasContext.tool";
import { executeListCardTemplates } from "../tools/listCardTemplates.tool";
import { executeListHtmlDiagramTemplates } from "../tools/listHtmlDiagramTemplates.tool";
import { executeFilterSvgDiagrams } from "../tools/filterSvgDiagrams.tool";
import { executeListFooterTemplates } from "../tools/listFooterTemplates.tool";
import { executeListHeaderTemplates } from "../tools/listHeaderTemplates.tool";

function testCanvasContext() {
  const ctx = getAgentCanvasContext("linkedin_1_1");
  assert.equal(ctx.widthPx, 1080);
  assert.equal(ctx.heightPx, 1080);
  assert.equal(ctx.documentModel.bands.length, 3);
  assert.equal(ctx.documentModel.editorSurface, "html_iframe");

  const toolCtx = executeGetCanvasContext({ preset: "linkedin_4_5" });
  assert.equal(toolCtx.heightPx, 1350);
  console.log("✓ get_canvas_context");
}

function testHeaderCatalog() {
  const result = executeListHeaderTemplates({ group: "B", limit: 5 });
  assert.equal(result.section, "header");
  assert.ok(result.count > 0);
  assert.ok(result.count <= 5);
  assert.ok(result.templates.every((t) => t.id.startsWith("hdr-")));
  console.log(`✓ list_header_templates (${result.count} templates)`);
}

function testFooterCatalog() {
  const result = executeListFooterTemplates({
    closureIntent: "conversion",
    limit: 10,
  });
  assert.equal(result.section, "footer");
  assert.ok(result.count > 0);
  assert.ok(
    result.templates.every((t) => t.closureIntent === "conversion")
  );
  console.log(`✓ list_footer_templates (${result.count} templates)`);
}

function testCardCatalog() {
  const result = executeListCardTemplates({ limit: 10 });
  assert.equal(result.section, "card");
  assert.ok(result.count > 0);
  assert.ok(result.templates.every((t) => t.id.startsWith("crd-")));
  console.log(`✓ list_card_templates (${result.count} templates)`);
}

function testHtmlDiagramCatalog() {
  const result = executeListHtmlDiagramTemplates({ limit: 5 });
  assert.equal(result.section, "html-diagram");
  assert.ok(result.count > 0);
  assert.ok(result.templates.every((t) => t.id.length > 0));
  console.log(`✓ list_html_diagram_templates (${result.count} templates)`);
}

function testSvgDiagramFilter() {
  const result = executeFilterSvgDiagrams({
    diagramType: "chronology",
    limit: 5,
  });
  assert.equal(result.section, "svg-diagram");
  assert.ok(result.count > 0);
  console.log(`✓ filter_svg_diagrams (${result.count} matches)`);
}

testCanvasContext();
testHeaderCatalog();
testFooterCatalog();
testCardCatalog();
testHtmlDiagramCatalog();
testSvgDiagramFilter();
console.log("\nAll catalog tool tests passed.");
