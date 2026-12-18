'use client';

import { getScaledFontSizes } from '@/lib/editor/slide-typography';
import { useSlideTypographyStore } from '@/store/slide-typography-store';

export function useSlideFontSizes() {
  const sizePreset = useSlideTypographyStore((s) => s.sizePreset);
  const scalePercent = useSlideTypographyStore((s) => s.scalePercent);
  return getScaledFontSizes(sizePreset, scalePercent);
}
