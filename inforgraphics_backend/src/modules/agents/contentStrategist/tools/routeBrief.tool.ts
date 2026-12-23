import { z } from "zod";
import { tool } from "langchain";
import type { ContentStrategistDeps } from "../deps";
import { routeBrief } from "../lib/briefRouter";
import { getColorPresetById } from "../services/colorPresets.service";
import { getFontComboById } from "../services/fontCombos.service";

export function executeRouteBrief(deps: ContentStrategistDeps) {
  const brief = deps.runContext.userBrief;
  if (!brief) {
    return { ok: false, error: "No user brief on run context." };
  }

  const route = routeBrief(brief, deps.runContext.designSeed);
  deps.runContext.briefRoute = route;

  const preset = getColorPresetById(route.suggestedColorPresetId);
  const combo = getFontComboById(route.suggestedFontComboId);
  if (preset) {
    deps.runContext.selectedColorPresetId = preset.id;
    deps.runContext.selectedColorPresetName = preset.name;
  }
  if (combo) {
    deps.runContext.selectedFontComboId = combo.id;
    deps.runContext.selectedFontComboLabel = combo.label;
  }

  return {
    ok: true,
    route,
    autoSelected: {
      colorPresetId: deps.runContext.selectedColorPresetId,
      fontComboId: deps.runContext.selectedFontComboId,
    },
    nextSteps: [
      "Build sections from the brief using structureHints — not a fixed blueprint.",
      `Target ${route.suggestedBodySectionCount.min}–${route.suggestedBodySectionCount.max} body sections when enriching sparse briefs.`,
      `list_color_presets with category "${route.paletteCategory}" if you want alternatives.`,
      `list_font_combos with category "${route.fontCategory}" if you want alternatives.`,
      "Optional: list_header_templates / list_card_templates / list_footer_templates for templateHints.",
      "Call finalize_content_plan when copy and layoutIntent are complete.",
    ],
  };
}

export function createRouteBriefTool(deps: ContentStrategistDeps) {
  return tool(
    async () => JSON.stringify(executeRouteBrief(deps)),
    {
      name: "route_brief",
      description:
        "REQUIRED after get_canvas_context. Returns palette/font categories, structure hints, and suggested catalog ids. Does not prescribe section IDs or grid layout.",
      schema: z.object({}),
    }
  );
}
