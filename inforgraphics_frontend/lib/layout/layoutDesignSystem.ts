import { fetchColorPresets } from "@/lib/api/color-presets";
import { fetchFontCombos } from "@/lib/api/font-combos";
import { loadGoogleFonts } from "@/lib/fonts/google-fonts";
import {
  normalizePresetColors,
  type DesignThemeTokens,
} from "@/lib/theme/designColors";
import { useDesignFontStore } from "@/stores/designFontStore";
import { useDesignThemeStore } from "@/stores/designThemeStore";
import type {
  LayoutDesignSystem,
  LayoutDesignSystemFonts,
  LayoutDocument,
} from "@/types/layoutDocument";

/**
 * Apply layout JSON design tokens to Zustand stores (for sidebar + compile).
 */
export function applyLayoutDesignSystemToStores(
  designSystem: LayoutDesignSystem | undefined
): void {
  if (!designSystem) return;

  if (designSystem.colors) {
    useDesignThemeStore.setState({
      paletteId: designSystem.colorPresetId,
      paletteSlug: null,
      paletteName: designSystem.colorPresetName ?? null,
      isCustom: false,
      tokens: normalizePresetColors(designSystem.colors),
    });
  }

  if (designSystem.fonts) {
    const fonts = designSystem.fonts;
    loadGoogleFonts([
      { family: fonts.headingFontFamily, weight: fonts.headingFontWeight },
      { family: fonts.bodyFontFamily, weight: fonts.bodyFontWeight },
    ]);
    useDesignFontStore.setState({
      mode: designSystem.fontComboId ? "combo" : "custom",
      comboId: designSystem.fontComboId,
      comboSlug: null,
      headingFontFamily: fonts.headingFontFamily,
      headingFontWeight: fonts.headingFontWeight,
      bodyFontFamily: fonts.bodyFontFamily,
      bodyFontWeight: fonts.bodyFontWeight,
    });
  }
}

/**
 * Resolve design system from layout meta, falling back to catalog lookups by ID.
 */
export async function resolveLayoutDesignSystem(
  designSystem: LayoutDesignSystem | undefined
): Promise<LayoutDesignSystem | undefined> {
  if (!designSystem) return undefined;

  let colors: DesignThemeTokens | undefined = designSystem.colors;
  let fonts: LayoutDesignSystemFonts | undefined = designSystem.fonts;

  if (!colors && designSystem.colorPresetId) {
    const presets = await fetchColorPresets();
    const palette = presets.variants
      .flatMap((g) => g.palettes)
      .find((p) => p.id === designSystem.colorPresetId);
    if (palette) colors = palette.colors;
  }

  if (!fonts && designSystem.fontComboId) {
    const { combos } = await fetchFontCombos("all");
    const combo = combos.find((c) => c.id === designSystem.fontComboId);
    if (combo) {
      fonts = {
        headingFontFamily: combo.headingFontFamily,
        headingFontWeight: combo.headingFontWeight,
        bodyFontFamily: combo.bodyFontFamily,
        bodyFontWeight: combo.bodyFontWeight,
      };
    }
  }

  if (!colors || !fonts) return designSystem;

  return {
    ...designSystem,
    colors,
    fonts,
  };
}

export async function applyLayoutDesignSystemFromDocument(
  doc: LayoutDocument
): Promise<void> {
  const resolved = await resolveLayoutDesignSystem(doc.meta.designSystem);
  applyLayoutDesignSystemToStores(resolved);
}

export function buildLayoutDesignSystemFromStores(): LayoutDesignSystem {
  const theme = useDesignThemeStore.getState();
  const fonts = useDesignFontStore.getState();

  return {
    colorPresetId: theme.paletteId ?? "custom",
    colorPresetName: theme.paletteName ?? (theme.isCustom ? "Custom" : undefined),
    fontComboId: fonts.comboId ?? "custom",
    fontComboLabel:
      fonts.mode === "combo" && fonts.comboId
        ? `${fonts.headingFontFamily} + ${fonts.bodyFontFamily}`
        : "Custom fonts",
    colors: theme.tokens,
    fonts: {
      headingFontFamily: fonts.headingFontFamily,
      headingFontWeight: fonts.headingFontWeight,
      bodyFontFamily: fonts.bodyFontFamily,
      bodyFontWeight: fonts.bodyFontWeight,
    },
  };
}

export function patchLayoutDocumentDesignSystem(
  doc: LayoutDocument,
  designSystem: LayoutDesignSystem
): LayoutDocument {
  return {
    ...doc,
    meta: {
      ...doc.meta,
      designSystem,
    },
  };
}

export function getCompileDesignFromDocument(doc: LayoutDocument): {
  designTheme: DesignThemeTokens;
  designFonts: LayoutDesignSystemFonts;
} {
  const themeState = useDesignThemeStore.getState();
  const fontState = useDesignFontStore.getState();
  const ds = doc.meta.designSystem;

  return {
    designTheme: ds?.colors ?? themeState.tokens,
    designFonts: ds?.fonts ?? {
      headingFontFamily: fontState.headingFontFamily,
      headingFontWeight: fontState.headingFontWeight,
      bodyFontFamily: fontState.bodyFontFamily,
      bodyFontWeight: fontState.bodyFontWeight,
    },
  };
}
