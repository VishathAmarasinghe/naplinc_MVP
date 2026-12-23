import fs from "fs";
import { z } from "zod";
import { tool } from "langchain";
import { PATTERN_TEMPLATE_FILES, resolveLayoutFixturePath } from "../lib/paths";

export function executeGetPatternTemplate(patternId: string): {
  patternId: string;
  template?: unknown;
  error?: string;
} {
  const file = PATTERN_TEMPLATE_FILES[patternId];
  if (!file) {
    return {
      patternId,
      error: `Unknown pattern. Available: ${Object.keys(PATTERN_TEMPLATE_FILES).join(", ")}`,
    };
  }
  try {
    const filePath = resolveLayoutFixturePath(file);
    const raw = fs.readFileSync(filePath, "utf8");
    return { patternId, template: JSON.parse(raw) };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Failed to load pattern";
    return { patternId, error: message };
  }
}

export function createGetPatternTemplateTool() {
  return tool(
    async (args: { patternId: string }) =>
      JSON.stringify(executeGetPatternTemplate(args.patternId)),
    {
      name: "get_pattern_template",
      description:
        "Load a JSON layout fragment for a layoutPatternId (hero_title_subtitle_stats, stats_row_cards, footer_body).",
      schema: z.object({
        patternId: z.string().min(1),
      }),
    }
  );
}
