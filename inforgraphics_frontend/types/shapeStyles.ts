/** Bbox-based shapes: Phase 1 primitives + Phase 2 preset SVG paths */
export type ShapeType =
  | "rectangle"
  | "pill"
  | "circle"
  | "ellipse"
  | "triangle"
  | "diamond"
  | "hexagon"
  | "star";

export type FillVariant = "solid" | "gradient" | "transparent";

export type DepthVariant = "flat" | "shadow" | "elevated";

export type BorderType =
  | "none"
  | "solid"
  | "dashed"
  | "dotted"
  | "double"
  | "glow";

export type GradientStop = {
  offset: number;
  color: string;
};

export type ShapeFill =
  | { variant: "solid"; color: string }
  | {
      variant: "gradient";
      type?: "linear";
      angle?: number;
      stops: GradientStop[];
    }
  | { variant: "transparent" };

/** Shape border / outline (JSON / LLM) */
export type ShapeStroke = {
  /** @default solid */
  style?: BorderType;
  color?: string;
  width?: number;
  /** Custom dash pattern in canvas px (dashed only) */
  dash?: number[];
  /** Glow blur radius in canvas px (glow only; default derived from width) */
  glowBlur?: number;
  /** Inner ring width for double (optional; default derived from width) */
  innerWidth?: number;
};

export type ShapeCorners = {
  /** Corner radius in canvas px (rectangle / pill; clamped by compiler) */
  radius: number;
};

export type ShapeDepth = {
  variant: DepthVariant;
  elevation?: 1 | 2 | 3;
};

/** Authoring-time shape definition (JSON / LLM) */
export type ShapeDefinition = {
  type: ShapeType;
  fill: ShapeFill;
  stroke?: ShapeStroke;
  corners?: ShapeCorners;
  depth?: ShapeDepth;
};

export type ResolvedGradient = {
  type: "linear";
  angle: number;
  stops: GradientStop[];
};

export type ResolvedShadow = {
  offsetX: number;
  offsetY: number;
  blur: number;
  color: string;
};

/** Resolved border emitted by the layout compiler */
export type ResolvedShapeStroke = {
  style: BorderType;
  color: string;
  width: number;
  dashArray?: string;
  /** Inset from edge for inner ring (double) */
  doubleInsetPx?: number;
  doubleInnerWidth?: number;
  glowBlur?: number;
};

/** Resolved styles emitted by the layout compiler */
export type ShapeRenderStyles = {
  shapeType: ShapeType;
  fillVariant: FillVariant;
  fillColor?: string;
  fillOpacity: number;
  gradient?: ResolvedGradient;
  stroke?: ResolvedShapeStroke;
  cornerRadiusPx: number;
  depth: DepthVariant;
  shadow?: ResolvedShadow;
  /** Inset geometry so strokes/shadows stay inside the bbox (frame backgrounds). */
  strokeInsetPx?: number;
};
