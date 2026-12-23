import { z } from "zod";
import { tool } from "langchain";
import type { ContentStrategistDeps } from "../deps";
import {
  pickColorPresetId,
  pickFontComboId,
} from "../lib/briefRouter";
import { getColorPresetById } from "../services/colorPresets.service";
import { getFontComboById } from "../services/fontCombos.service";

export const pickAlternateDesignInputSchema = z.object({
  rotate: z
    .enum(["both", "palette", "fonts"])
    .optional()
    .default("both")
    .describe("Which tokens to rotate"),
});

export function executePickAlternateDesign(
  raw: unknown,
  deps: ContentStrategistDeps
) {
  const input =
    raw && typeof raw === "object" && "rotate" in (raw as object)
      ? (raw as { rotate?: "both" | "palette" | "fonts" })
      : { rotate: "both" as const };

  const route = deps.runContext.briefRoute;
  const brief = deps.runContext.userBrief;
  if (!route || !brief) {
    return {
      ok: false,
      error: "Call route_brief first.",
    };
  }

  deps.runContext.designSeed = `${deps.runContext.designSeed}:alt:${Date.now()}`;
  const seed = deps.runContext.designSeed;
  const excludePalette = deps.runContext.selectedColorPresetId
    ? [deps.runContext.selectedColorPresetId]
    : [];
  const excludeFont = deps.runContext.selectedFontComboId
    ? [deps.runContext.selectedFontComboId]
    : [];

  let paletteId = deps.runContext.selectedColorPresetId;
  let fontId = deps.runContext.selectedFontComboId;

  if (input.rotate === "both" || input.rotate === "palette") {
    paletteId = pickColorPresetId(route.paletteCategory, seed, excludePalette);
    const preset = getColorPresetById(paletteId);
    if (preset) {
      deps.runContext.selectedColorPresetId = preset.id;
      deps.runContext.selectedColorPresetName = preset.name;
    }
  }

  if (input.rotate === "both" || input.rotate === "fonts") {
    fontId = pickFontComboId(route.fontCategory, seed, excludeFont);
    const combo = getFontComboById(fontId);
    if (combo) {
      deps.runContext.selectedFontComboId = combo.id;
      deps.runContext.selectedFontComboLabel = combo.label;
    }
  }

  return {
    ok: true,
    selected: {
      colorPresetId: deps.runContext.selectedColorPresetId,
      colorPresetName: deps.runContext.selectedColorPresetName,
      fontComboId: deps.runContext.selectedFontComboId,
      fontComboLabel: deps.runContext.selectedFontComboLabel,
    },
  };
}

export function createPickAlternateDesignTool(deps: ContentStrategistDeps) {
  return tool(
    async (args: z.infer<typeof pickAlternateDesignInputSchema>) => {
      const result = executePickAlternateDesign(args, deps);
      return JSON.stringify(result);
    },
    {
      name: "pick_alternate_design",
      description:
        "Rotate palette and/or fonts within the routed category (same story, different visual design).",
      schema: pickAlternateDesignInputSchema,
    }
  );
}
