import { normalizeHex } from '@/lib/theme/slide-colors';

export interface GradientColorStops {
  /** 0–100: where background color is anchored along the gradient. */
  bgStop: number;
  /** 0–100: where accent color is anchored along the gradient. */
  accentStop: number;
}

export interface LinearGradientSettings extends GradientColorStops {
  /** Degrees: 180 = top→bottom, 90 = left→right. */
  angle: number;
}

export interface RadialGradientSettings extends GradientColorStops {
  centerX: number;
  centerY: number;
}

export const LINEAR_VERTICAL_ANGLE = 180;
export const LINEAR_HORIZONTAL_ANGLE = 90;

export const DEFAULT_LINEAR_GRADIENT: LinearGradientSettings = {
  angle: LINEAR_VERTICAL_ANGLE,
  bgStop: 0,
  accentStop: 100,
};

export const DEFAULT_RADIAL_GRADIENT: RadialGradientSettings = {
  centerX: 50,
  centerY: 50,
  bgStop: 0,
  accentStop: 100,
};

export type AdjustableGradientKind = 'linear' | 'radial';

export function clampStop(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function buildLinearGradientCss(
  settings: LinearGradientSettings,
  backgroundHex: string,
  accentHex: string
): string {
  const bg = normalizeHex(backgroundHex);
  const accent = normalizeHex(accentHex);
  const bgStop = clampStop(settings.bgStop);
  const accentStop = clampStop(settings.accentStop);
  return `linear-gradient(${settings.angle}deg, ${bg} ${bgStop}%, ${accent} ${accentStop}%)`;
}

export function buildRadialGradientCss(
  settings: RadialGradientSettings,
  backgroundHex: string,
  accentHex: string
): string {
  const bg = normalizeHex(backgroundHex);
  const accent = normalizeHex(accentHex);
  const bgStop = clampStop(settings.bgStop);
  const accentStop = clampStop(settings.accentStop);
  const x = clampStop(settings.centerX);
  const y = clampStop(settings.centerY);
  return `radial-gradient(circle at ${x}% ${y}%, ${bg} ${bgStop}%, ${accent} ${accentStop}%)`;
}

export function buildAdjustableGradientCss(
  kind: AdjustableGradientKind,
  settings: LinearGradientSettings | RadialGradientSettings,
  backgroundHex: string,
  accentHex: string
): string {
  if (kind === 'linear') {
    return buildLinearGradientCss(settings as LinearGradientSettings, backgroundHex, accentHex);
  }
  return buildRadialGradientCss(settings as RadialGradientSettings, backgroundHex, accentHex);
}
