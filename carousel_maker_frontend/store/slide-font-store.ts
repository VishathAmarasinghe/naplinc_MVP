'use client';

import { create } from 'zustand';
import type { CarouselFontCombo } from '@/lib/api/font-combos';
import { loadGoogleFonts, type FontSpec } from '@/lib/fonts/google-fonts';

export type FontMode = 'combo' | 'custom';

export interface SlideFontState {
  mode: FontMode;
  comboId: string | null;
  comboSlug: string | null;
  headingFontFamily: string;
  headingFontWeight: string;
  bodyFontFamily: string;
  bodyFontWeight: string;
}

export const DEFAULT_SLIDE_FONTS: SlideFontState = {
  mode: 'combo',
  comboId: null,
  comboSlug: null,
  headingFontFamily: 'DM Serif Display',
  headingFontWeight: '700',
  bodyFontFamily: 'DM Sans',
  bodyFontWeight: '400',
};

function applyFontsToDocument(specs: FontSpec[]) {
  loadGoogleFonts(specs);
}

interface SlideFontStore extends SlideFontState {
  applyCombo: (combo: CarouselFontCombo) => void;
  setCustomFonts: (fonts: Partial<Pick<SlideFontState, 'headingFontFamily' | 'headingFontWeight' | 'bodyFontFamily' | 'bodyFontWeight'>>) => void;
  setMode: (mode: FontMode) => void;
}

export const useSlideFontStore = create<SlideFontStore>((set, get) => ({
  ...DEFAULT_SLIDE_FONTS,

  applyCombo: (combo) => {
    const next = {
      mode: 'combo' as const,
      comboId: combo.id,
      comboSlug: combo.slug,
      headingFontFamily: combo.headingFontFamily,
      headingFontWeight: combo.headingFontWeight,
      bodyFontFamily: combo.bodyFontFamily,
      bodyFontWeight: combo.bodyFontWeight,
    };
    applyFontsToDocument([
      { family: next.headingFontFamily, weight: next.headingFontWeight },
      { family: next.bodyFontFamily, weight: next.bodyFontWeight },
    ]);
    set(next);
  },

  setCustomFonts: (fonts) => {
    const state = get();
    const next = {
      ...state,
      mode: 'custom' as const,
      comboId: null,
      comboSlug: null,
      headingFontFamily: fonts.headingFontFamily ?? state.headingFontFamily,
      headingFontWeight: fonts.headingFontWeight ?? state.headingFontWeight,
      bodyFontFamily: fonts.bodyFontFamily ?? state.bodyFontFamily,
      bodyFontWeight: fonts.bodyFontWeight ?? state.bodyFontWeight,
    };
    applyFontsToDocument([
      { family: next.headingFontFamily, weight: next.headingFontWeight },
      { family: next.bodyFontFamily, weight: next.bodyFontWeight },
    ]);
    set(next);
  },

  setMode: (mode) => set({ mode }),
}));
