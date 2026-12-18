import type { z } from "zod";

const FIX_HINTS: Array<{ match: RegExp; hint: string }> = [
  {
    match: /sections.*at least 2/i,
    hint: "Provide at least 2 top-level sections (e.g. hero + footer). Stats belong in hero.nestedSections[], not as a second top-level stats-only section unless intentional.",
  },
  {
    match: /blocks\.\d+\.content.*Invalid/i,
    hint: "Text blocks: content must be a string. KPI blocks: content must be { \"value\": \"3×\", \"label\": \"Short label\" } — not separate stat/label fields.",
  },
  {
    match: /memorySentence/i,
    hint: "memorySentence must be ≤120 characters.",
  },
  {
    match: /rowSpanHint sum/i,
    hint: "Sum of top-level section rowSpanHint values must be ≤ 24.",
  },
  {
    match: /iconCollectionLock|iconSemantic/i,
    hint: "Every iconSemantic.prefix must equal iconCollectionLock.prefix (one collection per infographic).",
  },
  {
    match: /colorPresetId|fontComboId/i,
    hint: "Use ids from list_color_presets / list_font_combos (and select_* tools).",
  },
];

export function formatValidationErrors(issues: z.ZodIssue[]): string[] {
  return issues.map((issue) => {
    const path = issue.path.join(".") || "root";
    let line = `${path}: ${issue.message}`;
    for (const { match, hint } of FIX_HINTS) {
      if (match.test(path) || match.test(issue.message)) {
        line += ` — Fix: ${hint}`;
        break;
      }
    }
    return line;
  });
}

export const FINALIZE_KPI_EXAMPLE = `KPI block example:
{ "blockId": "stat-1", "blockType": "kpi_block", "priority": "L2", "content": { "value": "3×", "label": "Faster drafts" }, "iconSemantic": { "prefix": "material-symbols", "name": "speed" } }

Place 3 KPI blocks inside hero.nestedSections[{ "id": "hero-stats", "sectionKey": "stats", "layoutPatternId": "stats_row_cards", "rowSpanHint": 4, "blocks": [ ...3 kpi blocks... ] }].
Top-level sections: hero (rowSpanHint 14) + footer (rowSpanHint 10). Do NOT put KPI objects in hero.blocks — only title/subtitle text blocks there.`;
