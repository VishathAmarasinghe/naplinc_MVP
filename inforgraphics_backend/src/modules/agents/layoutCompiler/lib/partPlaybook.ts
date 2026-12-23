import type { LlmLayoutPart } from "./partPlan";

const STAT_CARD_ROWS = `Stat card internal rows (inside each card subgrid):
- Rows 1–2: icon (centered)
- Row 3: value (role "stat")
- Row 4: label (role "label")`;

export function buildPartPlaybook(part: LlmLayoutPart): string {
  if (part.kind === "nested_section") {
    return [
      "Playbook: nested KPI / stats section",
      "- Build one section node with id = handoff nested id (no nested: prefix on sectionNode.id).",
      "- subgrid.rows must equal handoff rowSpanHint for this nested section.",
      "- Child stat cards: equal colSpan (e.g. 4+4+4 on 12 columns).",
      "- Card children use rows 1–4 within each card (not canvas rows).",
      STAT_CARD_ROWS,
    ].join("\n");
  }

  return [
    "Playbook: top-level section",
    "- sectionNode.id = handoff section id (e.g. hero, footer).",
    `- grid.rowStart=${part.rowStart}, grid.rowSpan=${part.rowSpan} on the 12×24 root stack.`,
    "- subgrid.rows must equal section rowSpanHint.",
    "- Include title/subtitle/body blocks from handoff; attach pending nested children by id if noted.",
    STAT_CARD_ROWS,
  ].join("\n");
}
