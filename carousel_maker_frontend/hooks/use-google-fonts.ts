'use client';

import { useEffect } from 'react';
import { loadGoogleFonts } from '@/lib/fonts/google-fonts';
import { useSlideFontStore } from '@/store/slide-font-store';

/** Keeps the active slide fonts loaded via Google Fonts CSS. */
export function useGoogleFontsLoader() {
  const headingFontFamily = useSlideFontStore((s) => s.headingFontFamily);
  const headingFontWeight = useSlideFontStore((s) => s.headingFontWeight);
  const bodyFontFamily = useSlideFontStore((s) => s.bodyFontFamily);
  const bodyFontWeight = useSlideFontStore((s) => s.bodyFontWeight);

  useEffect(() => {
    loadGoogleFonts([
      { family: headingFontFamily, weight: headingFontWeight },
      { family: bodyFontFamily, weight: bodyFontWeight },
    ]);
  }, [headingFontFamily, headingFontWeight, bodyFontFamily, bodyFontWeight]);
}
