import type { StrategistHandoff } from "../../contentStrategist/types";
import {
  getColorPresetFullById,
  type DesignThemeTokens,
} from "../../contentStrategist/services/colorPresets.service";
import { getFontComboById } from "../../contentStrategist/services/fontCombos.service";
import type { LayoutDocument } from "../types";

export type LayoutDesignSystemFonts = {
  headingFontFamily: string;
  headingFontWeight: string;
  bodyFontFamily: string;
  bodyFontWeight: string;
};

export type LayoutDesignSystem = {
  colorPresetId: string;
  colorPresetName?: string;
  fontComboId: string;
  fontComboLabel?: string;
  colors: DesignThemeTokens;
  fonts: LayoutDesignSystemFonts;
};

/**
 * Copies strategist design tokens into the layout document so the frontend can render
 * without a separate handoff artifact.
 */
export function attachLayoutDesignSystem(
  doc: LayoutDocument,
  handoff: StrategistHandoff
): LayoutDocument {
  const { designSystem } = handoff;
  const colorPreset = getColorPresetFullById(designSystem.colorPresetId);
  const fontCombo = getFontComboById(designSystem.fontComboId);

  const colors: DesignThemeTokens =
    colorPreset?.colors ??
    ({
      background: "#FFFFFF",
      surface: "#F6F8FC",
      primary: "#2563EB",
      secondary: "#60A5FA",
      accent: "#0EA5E9",
      textPrimary: "#0F172A",
      textSecondary: "#475569",
      border: "#E2E8F0",
      chart: ["#2563EB", "#0EA5E9", "#22C55E", "#F59E0B", "#8B5CF6"],
    } satisfies DesignThemeTokens);

  const fonts: LayoutDesignSystemFonts = fontCombo
    ? {
        headingFontFamily: fontCombo.headingFontFamily,
        headingFontWeight: fontCombo.headingFontWeight,
        bodyFontFamily: fontCombo.bodyFontFamily,
        bodyFontWeight: fontCombo.bodyFontWeight,
      }
    : {
        headingFontFamily: "DM Serif Display",
        headingFontWeight: "700",
        bodyFontFamily: "DM Sans",
        bodyFontWeight: "400",
      };

  const metaDesignSystem: LayoutDesignSystem = {
    colorPresetId: designSystem.colorPresetId,
    colorPresetName: designSystem.colorPresetName,
    fontComboId: designSystem.fontComboId,
    fontComboLabel: designSystem.fontComboLabel,
    colors,
    fonts,
  };

  const archetypeId =
    handoff.thinkingTrace.storyStructure?.archetypeId ?? undefined;

  return {
    ...doc,
    meta: {
      ...doc.meta,
      designSystem: metaDesignSystem,
      storyArchetypeId: archetypeId,
      storyArchetypeLabel: archetypeId
        ? archetypeId.replace(/_/g, " ")
        : undefined,
    },
  };
}
