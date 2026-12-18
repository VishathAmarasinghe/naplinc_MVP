'use client';

import { create } from 'zustand';
import type { CarouselColorPalette } from '@/lib/api/color-palettes';
import {
  DEFAULT_SLIDE_THEME,
  normalizeHex,
  type SlideColorTriplet,
  type SlideThemeState,
} from '@/lib/theme/slide-colors';

interface SlideThemeStore extends SlideThemeState {
  applyPalette: (palette: CarouselColorPalette) => void;
  setCustomColors: (colors: Partial<SlideColorTriplet>) => void;
  resetToDefault: () => void;
}

export const useSlideThemeStore = create<SlideThemeStore>((set) => ({
  ...DEFAULT_SLIDE_THEME,

  applyPalette: (palette) =>
    set({
      paletteId: palette.id,
      paletteSlug: palette.slug,
      isCustom: false,
      background: normalizeHex(palette.background),
      textColor: normalizeHex(palette.textColor),
      accentColor: normalizeHex(palette.accentColor),
    }),

  setCustomColors: (colors) =>
    set((state) => ({
      ...state,
      isCustom: true,
      paletteId: null,
      paletteSlug: null,
      background: colors.background
        ? normalizeHex(colors.background)
        : state.background,
      textColor: colors.textColor ? normalizeHex(colors.textColor) : state.textColor,
      accentColor: colors.accentColor
        ? normalizeHex(colors.accentColor)
        : state.accentColor,
    })),

  resetToDefault: () => set({ ...DEFAULT_SLIDE_THEME }),
}));
