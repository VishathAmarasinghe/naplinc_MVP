'use client';

import { fontSlug } from '@vb/renderer';
import { useEffect } from 'react';
import { useCarousel } from './store';

const asked = new Set<string>();

/** Makes fonts known to the editor itself, so that their names can be shown in them. The browser fetches one when it is first shown. */
export function useFontsOf(fonts: { family: string; weight: number }[]): void {
  const base = useCarousel((s) => s.loaded?.ctx.filesBaseUrl);
  useEffect(() => {
    if (base === undefined) return;
    for (const { family, weight } of fonts) {
      const key = `${family}|${weight}`;
      if (asked.has(key)) continue;
      asked.add(key);
      const slug = fontSlug(family);
      document.fonts.add(new FontFace(family, `url('${base}/fonts/${slug}/${slug}-latin-${weight}-normal.woff2') format('woff2')`, { weight: String(weight), display: 'swap' }));
    }
  }, [base, fonts]);
}
