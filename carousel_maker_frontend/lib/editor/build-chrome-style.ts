import type { CSSProperties } from 'react';
import type { ChromeFill, CounterShape } from '@/lib/editor/slide-chrome';

export interface ChromeColorPair {
  accent: string;
  background: string;
  text: string;
}

function scaledPx(value: number, scale: number): number {
  return Math.max(0, value * scale);
}

function resolveBorderRadius(
  shape: CounterShape | 'rectangle',
  borderRadius: number,
  scale: number
): string | number {
  if (shape === 'circle') {
    return '9999px';
  }
  return scaledPx(borderRadius, scale);
}

export function buildChromeSurfaceStyle(
  fill: ChromeFill,
  shape: CounterShape | 'rectangle',
  borderRadius: number,
  scale: number,
  colors: ChromeColorPair
): CSSProperties {
  const radius = resolveBorderRadius(shape, borderRadius, scale);

  if (fill === 'filled') {
    return {
      backgroundColor: colors.accent,
      color: colors.background,
      border: `${Math.max(1, 2 * scale)}px solid transparent`,
      borderRadius: radius,
    };
  }

  return {
    backgroundColor: 'transparent',
    color: colors.accent,
    border: `${Math.max(1, 2 * scale)}px solid ${colors.accent}`,
    borderRadius: radius,
  };
}

/** Counter badge size at 1080px slide width (before thumbnail scale). */
const COUNTER_CIRCLE_SIZE_BASE = 60;
const COUNTER_SQUARE_SIZE_BASE = 60;

export function buildCounterDimensions(
  shape: CounterShape,
  scale: number
): Pick<
  CSSProperties,
  'width' | 'height' | 'minWidth' | 'minHeight' | 'padding' | 'boxSizing' | 'aspectRatio'
> {
  if (shape === 'rectangle') {
    const side = Math.max(30, COUNTER_SQUARE_SIZE_BASE * scale);
    return {
      width: side,
      height: side,
      minWidth: side,
      minHeight: side,
      aspectRatio: '1 / 1',
      padding: 0,
      boxSizing: 'border-box',
    };
  }

  const diameter = Math.max(28, COUNTER_CIRCLE_SIZE_BASE * scale);
  return {
    width: diameter,
    height: diameter,
    minWidth: diameter,
    minHeight: diameter,
    padding: 0,
    boxSizing: 'border-box',
  };
}

export function buildCornerDimensions(
  scale: number
): Pick<CSSProperties, 'minWidth' | 'minHeight' | 'padding'> {
  const padX = Math.max(10, 12 * scale);
  const padY = Math.max(5, 6 * scale);
  return {
    minWidth: Math.max(56, 68 * scale),
    minHeight: Math.max(22, 26 * scale),
    padding: `${padY}px ${padX}px`,
  };
}
