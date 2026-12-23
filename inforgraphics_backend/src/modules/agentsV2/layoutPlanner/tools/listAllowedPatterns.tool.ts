import { z } from "zod";
import { tool } from "langchain";
import { ALLOWED_LAYOUT_PATTERNS } from "../schemas/spatialBlueprint.schema";

const PATTERN_DESCRIPTIONS: Record<string, string> = {
  hero_title_subtitle: "Hero with title and subtitle only",
  hero_title_subtitle_stats: "Hero with title, subtitle, and nested KPI stats band",
  stats_row_cards: "Horizontal KPI stat cards row",
  features_row_icons: "Feature highlights with icons in a row",
  syllabus_list: "Vertical list of syllabus/list items",
  comparison_two_column: "Two-column comparison layout",
  footer_body: "Footer closure body text",
};

export function executeListAllowedPatterns() {
  return {
    patterns: ALLOWED_LAYOUT_PATTERNS.map((id) => ({
      id,
      description: PATTERN_DESCRIPTIONS[id] ?? id,
    })),
  };
}

export function createListAllowedPatternsTool() {
  return tool(
    async () => JSON.stringify(executeListAllowedPatterns()),
    {
      name: "list_allowed_patterns",
      description: "List allowed layoutPatternId values for section zoning.",
      schema: z.object({}),
    }
  );
}
