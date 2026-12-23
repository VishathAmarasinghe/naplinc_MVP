import { z } from "zod";
import { tool } from "langchain";
import type { StrategyAgentDeps } from "../strategyToolContext";
import {
  pickColorPresetId,
  pickFontComboId,
} from "../../intentRouter/briefRouter";
import { getColorPresetById, getFontComboById } from "../../shared/catalog";

export const pickAlternateDesignInputSchema = z.object({
  rotate: z.enum(["both", "palette", "fonts"]).optional().default("both"),
});

export function executePickAlternateDesign(raw: unknown, deps: StrategyAgentDeps) {
  const input =
    raw && typeof raw === "object" && "rotate" in (raw as object)
      ? (raw as { rotate?: "both" | "palette" | "fonts" })
      : { rotate: "both" as const };

  const route = deps.toolContext.intentRoute;
  const brief = deps.toolContext.userBrief;
  if (!route || !brief) {
    return { ok: false, error: "Intent route not available." };
  }

  deps.toolContext.designSeed = `${deps.toolContext.designSeed}:alt:${Date.now()}`;
  const seed = deps.toolContext.designSeed;
  const excludePalette = deps.toolContext.selectedColorPresetId
    ? [deps.toolContext.selectedColorPresetId]
    : [];
  const excludeFont = deps.toolContext.selectedFontComboId
    ? [deps.toolContext.selectedFontComboId]
    : [];

  if (input.rotate === "both" || input.rotate === "palette") {
    const paletteId = pickColorPresetId(route.paletteCategory, seed, excludePalette);
    const preset = getColorPresetById(paletteId);
    if (preset) {
      deps.toolContext.selectedColorPresetId = preset.id;
      deps.toolContext.selectedColorPresetName = preset.name;
    }
  }

  if (input.rotate === "both" || input.rotate === "fonts") {
    const fontId = pickFontComboId(route.fontCategory, seed, excludeFont);
    const combo = getFontComboById(fontId);
    if (combo) {
      deps.toolContext.selectedFontComboId = combo.id;
      deps.toolContext.selectedFontComboLabel = combo.label;
    }
  }

  deps.toolContext.emit({
    type: "design.alternate_picked",
    colorPresetId: deps.toolContext.selectedColorPresetId,
    fontComboId: deps.toolContext.selectedFontComboId,
  });

  return {
    ok: true,
    selected: {
      colorPresetId: deps.toolContext.selectedColorPresetId,
      colorPresetName: deps.toolContext.selectedColorPresetName,
      fontComboId: deps.toolContext.selectedFontComboId,
      fontComboLabel: deps.toolContext.selectedFontComboLabel,
    },
  };
}

export function createPickAlternateDesignTool(deps: StrategyAgentDeps) {
  return tool(
    async (args: z.infer<typeof pickAlternateDesignInputSchema>) =>
      JSON.stringify(executePickAlternateDesign(args, deps)),
    {
      name: "pick_alternate_design",
      description:
        "Rotate palette and/or fonts within the routed category (same story, different visual design).",
      schema: pickAlternateDesignInputSchema,
    }
  );
}
