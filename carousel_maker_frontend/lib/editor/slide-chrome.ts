export type CounterShape = 'rectangle' | 'circle';

export type ChromeFill = 'filled' | 'outline';

export interface CounterStyle {
  shape: CounterShape;
  fill: ChromeFill;
  /** Used when shape is rectangle (px at 1080 reference). */
  borderRadius: number;
}

/** Rectangular corner badge on intro slides; swipe label renders inside. */
export interface CornerElementStyle {
  enabled: boolean;
  fill: ChromeFill;
  borderRadius: number;
}

export interface SlideChromeState {
  counter: CounterStyle;
  corner: CornerElementStyle;
}

export const DEFAULT_COUNTER_STYLE: CounterStyle = {
  shape: 'circle',
  fill: 'filled',
  borderRadius: 8,
};

export const DEFAULT_CORNER_STYLE: CornerElementStyle = {
  enabled: true,
  fill: 'filled',
  borderRadius: 12,
};

export const COUNTER_BORDER_RADIUS_MAX = 32;
export const CORNER_BORDER_RADIUS_MAX = 32;
