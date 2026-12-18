import type { CSSProperties } from 'react';
import { normalizeHex } from '@/lib/theme/slide-colors';
import type { CarouselGradient } from './types';

export function buildGradientCss(
  cssTemplate: string,
  backgroundHex: string,
  accentHex: string
): string {
  const bg = normalizeHex(backgroundHex);
  const accent = normalizeHex(accentHex);
  return cssTemplate.replace(/__BG__/g, bg).replace(/__ACCENT__/g, accent);
}

export function buildGradientBackgroundStyle(
  gradient: CarouselGradient,
  backgroundHex: string,
  accentHex: string
): CSSProperties {
  return {
    background: buildGradientCss(gradient.css, backgroundHex, accentHex),
  };
}
