"use client";

import { create } from "zustand";
import type { ColorPresetRecord } from "@/lib/theme/designColors";
import {
  DEFAULT_DESIGN_THEME,
  normalizeHex,
  normalizePresetColors,
  type DesignThemeState,
  type DesignThemeTokens,
} from "@/lib/theme/designColors";

type CustomColorPatch = Partial<
  Pick<DesignThemeTokens, "background" | "textPrimary" | "primary">
>;

interface DesignThemeStore extends DesignThemeState {
  applyPalette: (palette: ColorPresetRecord) => void;
  setCustomColors: (colors: CustomColorPatch) => void;
  resetToDefault: () => void;
}

export const useDesignThemeStore = create<DesignThemeStore>((set) => ({
  ...DEFAULT_DESIGN_THEME,

  applyPalette: (palette) =>
    set({
      paletteId: palette.id,
      paletteSlug: palette.slug,
      paletteName: palette.name,
      isCustom: false,
      tokens: normalizePresetColors(palette.colors),
    }),

  setCustomColors: (colors) =>
    set((state) => ({
      ...state,
      isCustom: true,
      paletteId: null,
      paletteSlug: null,
      paletteName: null,
      tokens: {
        ...state.tokens,
        background: colors.background
          ? normalizeHex(colors.background)
          : state.tokens.background,
        textPrimary: colors.textPrimary
          ? normalizeHex(colors.textPrimary)
          : state.tokens.textPrimary,
        primary: colors.primary
          ? normalizeHex(colors.primary)
          : state.tokens.primary,
      },
    })),

  resetToDefault: () => set({ ...DEFAULT_DESIGN_THEME }),
}));
