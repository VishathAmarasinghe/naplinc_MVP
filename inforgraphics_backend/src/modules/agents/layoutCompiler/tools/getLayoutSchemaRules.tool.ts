import { z } from "zod";
import { tool } from "langchain";

const RULES_SUMMARY = `Design-first, then grid (compact):
- Read compilerGuidance + notesForAgent2 before placing cells
- Eye flow: hook → proof → closure; spacing = separation (large gap) vs relation (tight group)
- L1 focal point per band; footer must not compete with hero

LayoutDocument rules:
- schemaVersion: 1; meta.title + canvasPreset from handoff
- canvas: widthPx/heightPx by preset; grid 12×24; safeArea from handoff
- root: type stack, subgrid { columns: 12, rows: 24 }, children = sections only
- section: grid on parent + subgrid.rows = grid.rowSpan; sectionKey from handoff
- component: leaf with grid + component.kind (text|icon|shape|line|arrow)
- card: grid + card.variant + children components; stat cards use rows 1-2 icon, 3 value, 4 label
- Indices 1-based; no overlapping siblings; top-level rowSpan sum ≤ 24
- No pixel fields (x, y, width, height, fontSize)
- Copy verbatim from handoff blocks; single icon prefix throughout`;

export function executeGetLayoutSchemaRules(): { rules: string } {
  return { rules: RULES_SUMMARY };
}

export function createGetLayoutSchemaRulesTool() {
  return tool(
    async () => JSON.stringify(executeGetLayoutSchemaRules()),
    {
      name: "get_layout_schema_rules",
      description: "Returns compact LayoutDocument JSON rules for grid placement and node types.",
      schema: z.object({}),
    }
  );
}
