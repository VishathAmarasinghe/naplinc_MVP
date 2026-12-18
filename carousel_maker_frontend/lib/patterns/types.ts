export type PatternKind = 'svg' | 'css';

export interface CarouselPattern {
  id: string;
  name: string;
  featured: boolean;
  viewBox: string;
  width: number;
  height: number;
  kind?: PatternKind;
  svgTemplate?: string;
  /** CSS `background-image` value(s); use `__STROKE__` for themed foreground. */
  cssTemplate?: string;
  backgroundSize?: string;
}

export interface PatternCatalog {
  version: number;
  defaultOpacity: number;
  patterns: CarouselPattern[];
}

import type {
  LinearGradientSettings,
  RadialGradientSettings,
} from '@/lib/gradients/adjustable-gradient';

export type BackgroundEffectType = 'pattern' | 'gradient' | 'texture' | null;

export type GradientKind = 'preset' | 'linear' | 'radial';

export interface SlideBackgroundState {
  effectType: BackgroundEffectType;
  patternId: string | null;
  textureId: string | null;
  /** Preset gradient id (conic / special families). */
  gradientPresetId: string | null;
  gradientKind: GradientKind | null;
  linearGradient: LinearGradientSettings;
  radialGradient: RadialGradientSettings;
  opacity: number;
  /** When null, uses slide theme text color. */
  foregroundColor: string | null;
}
