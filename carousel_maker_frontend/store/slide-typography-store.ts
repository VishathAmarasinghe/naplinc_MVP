'use client';

import { create } from 'zustand';
import {
  FONT_SCALE_SLIDER_DEFAULT,
  type FontSizePreset,
  type TextAlignment,
} from '@/lib/editor/slide-typography';

interface SlideTypographyState {
  sizePreset: FontSizePreset;
  /** 75–125; scales all text proportionally from the active preset. */
  scalePercent: number;
  textAlign: TextAlignment;
  uppercaseTitles: boolean;
}

interface SlideTypographyStore extends SlideTypographyState {
  setSizePreset: (preset: FontSizePreset) => void;
  setScalePercent: (percent: number) => void;
  setTextAlign: (align: TextAlignment) => void;
  setUppercaseTitles: (value: boolean) => void;
}

export const useSlideTypographyStore = create<SlideTypographyStore>((set) => ({
  sizePreset: 'small',
  scalePercent: FONT_SCALE_SLIDER_DEFAULT,
  textAlign: 'left',
  uppercaseTitles: false,

  setSizePreset: (sizePreset) => set({ sizePreset }),
  setScalePercent: (scalePercent) => set({ scalePercent }),
  setTextAlign: (textAlign) => set({ textAlign }),
  setUppercaseTitles: (uppercaseTitles) => set({ uppercaseTitles }),
}));
