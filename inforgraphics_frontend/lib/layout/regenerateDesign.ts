import { fetchColorPresets } from "@/lib/api/color-presets";
import { fetchFontCombos } from "@/lib/api/font-combos";
import type { InfographicFontCombo } from "@/lib/api/font-combos";
import type { ColorPresetRecord } from "@/lib/theme/designColors";
import { useDesignFontStore } from "@/stores/designFontStore";
import { useDesignThemeStore } from "@/stores/designThemeStore";

function hashSeed(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i += 1) {
    h = (h * 31 + text.charCodeAt(i)) >>> 0;
  }
  return h;
}

function pickAlternate<T extends { id: string }>(
  items: T[],
  currentId: string | null,
  seed: string
): T | undefined {
  const pool = items.filter((item) => item.id !== currentId);
  if (pool.length === 0) return items[0];
  return pool[hashSeed(seed) % pool.length];
}

/**
 * Rotate palette/fonts within the current document category (or full catalog).
 */
export async function regenerateAlternateDesign(options?: {
  paletteCategory?: string;
  fontCategory?: string;
  seed?: string;
}): Promise<void> {
  const theme = useDesignThemeStore.getState();
  const fonts = useDesignFontStore.getState();
  const seed = options?.seed ?? `regen:${Date.now()}`;

  const presetGroups = await fetchColorPresets();
  let palettes = presetGroups.variants.flatMap((g) => g.palettes);
  if (options?.paletteCategory) {
    const filtered = palettes.filter((p) => p.category === options.paletteCategory);
    if (filtered.length > 0) palettes = filtered;
  }

  const currentPaletteId = theme.paletteId;
  const nextPalette = pickAlternate(palettes, currentPaletteId, seed);
  if (nextPalette) {
    useDesignThemeStore.getState().applyPalette(nextPalette as ColorPresetRecord);
  }

  const fontData = await fetchFontCombos(options?.fontCategory ?? "all");
  let combos: InfographicFontCombo[] = fontData.combos;
  if (options?.fontCategory && options.fontCategory !== "all") {
    const filtered = combos.filter((c) =>
      c.categories.includes(options.fontCategory!)
    );
    if (filtered.length > 0) combos = filtered;
  }

  const nextCombo = pickAlternate(combos, fonts.comboId, `${seed}:font`);
  if (nextCombo) {
    useDesignFontStore.getState().applyCombo(nextCombo);
  }
}

export function paletteCategoryFromDocument(
  designSystem: { colorPresetId?: string } | undefined
): string | undefined {
  if (!designSystem?.colorPresetId) return undefined;
  const id = designSystem.colorPresetId;
  const dash = id.indexOf("-");
  return dash > 0 ? id.slice(0, dash) : undefined;
}
