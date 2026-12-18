import type { CSSProperties } from 'react';
import { normalizeHex } from '@/lib/theme/slide-colors';
import type { CarouselPattern } from './types';

/** Use raw #hex in SVG; encodeURIComponent on the full document handles encoding. */
function colorForSvg(hex: string): string {
  return normalizeHex(hex);
}

function strokeRgba(hex: string, opacity: number): string {
  const normalized = normalizeHex(hex).slice(1);
  const r = parseInt(normalized.slice(0, 2), 16);
  const g = parseInt(normalized.slice(2, 4), 16);
  const b = parseInt(normalized.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${opacity})`;
}

function isCssPattern(pattern: CarouselPattern): boolean {
  return pattern.kind === 'css' || Boolean(pattern.cssTemplate);
}

function buildCssPatternBackgroundImage(
  pattern: CarouselPattern,
  foregroundHex: string,
  opacity: number
): string {
  const stroke = strokeRgba(foregroundHex, opacity);
  return (pattern.cssTemplate ?? '').replace(/__STROKE__/g, stroke);
}

export function sanitizeSvgTemplate(template: string): string {
  const withoutXmlns = template.replace(/\s*xmlns=(?:"[^"]*"|'[^']*')/gi, '');
  return withoutXmlns.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
}

export function buildPatternDataUrl(
  pattern: CarouselPattern,
  foregroundHex: string,
  opacity: number
): string {
  const fill = colorForSvg(foregroundHex);
  const svg = sanitizeSvgTemplate(pattern.svgTemplate ?? '')
    .replace(/__FILL__/g, fill)
    .replace(/__OPACITY__/g, String(opacity));
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export function buildPatternBackgroundImage(
  pattern: CarouselPattern,
  foregroundHex: string,
  opacity: number
): string {
  if (isCssPattern(pattern)) {
    return buildCssPatternBackgroundImage(pattern, foregroundHex, opacity);
  }
  return `url("${buildPatternDataUrl(pattern, foregroundHex, opacity)}")`;
}

export function buildPatternBackgroundStyle(
  pattern: CarouselPattern,
  backgroundHex: string,
  foregroundHex: string,
  opacity: number
): CSSProperties {
  const base: CSSProperties = {
    backgroundColor: normalizeHex(backgroundHex),
    backgroundImage: buildPatternBackgroundImage(pattern, foregroundHex, opacity),
    backgroundRepeat: 'repeat',
  };

  if (isCssPattern(pattern) && pattern.backgroundSize) {
    base.backgroundSize = pattern.backgroundSize;
  }

  return base;
}
