import { fetchColorPresets } from "@/lib/api/color-presets";
import { fetchFontCombos } from "@/lib/api/font-combos";
import { loadGoogleFonts } from "@/lib/fonts/google-fonts";
import { normalizePresetColors } from "@/lib/theme/designColors";
import { useDesignFontStore } from "@/stores/designFontStore";
import { useDesignThemeStore } from "@/stores/designThemeStore";
import type { ContentPlan } from "@/types/infographic";

/** Apply ContentPlan designSystem tokens to HTML editor theme stores (not layout grid). */
export async function applyContentPlanDesign(
  plan: ContentPlan
): Promise<void> {
  const { designSystem } = plan;

  const presets = await fetchColorPresets();
  const palette = presets.variants
    .flatMap((g) => g.palettes)
    .find((p) => p.id === designSystem.colorPresetId);

  if (palette) {
    useDesignThemeStore.setState({
      paletteId: palette.id,
      paletteSlug: palette.slug,
      paletteName: palette.name,
      isCustom: false,
      tokens: normalizePresetColors(palette.colors),
    });
  } else {
    useDesignThemeStore.setState({
      paletteId: designSystem.colorPresetId,
      paletteName: designSystem.colorPresetName,
      isCustom: true,
      tokens: useDesignThemeStore.getState().tokens,
    });
  }

  const { combos } = await fetchFontCombos("all");
  const combo = combos.find((c) => c.id === designSystem.fontComboId);

  if (combo) {
    loadGoogleFonts([
      { family: combo.headingFontFamily, weight: combo.headingFontWeight },
      { family: combo.bodyFontFamily, weight: combo.bodyFontWeight },
    ]);
    useDesignFontStore.setState({
      mode: "combo",
      comboId: combo.id,
      comboSlug: combo.slug,
      headingFontFamily: combo.headingFontFamily,
      headingFontWeight: combo.headingFontWeight,
      bodyFontFamily: combo.bodyFontFamily,
      bodyFontWeight: combo.bodyFontWeight,
    });
  }
}
