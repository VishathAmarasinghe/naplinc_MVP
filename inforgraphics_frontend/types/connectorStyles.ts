/** Normalized point inside the component grid cell (0–1) */
export type NormalizedPoint = {
  x: number;
  y: number;
};

export type LineDirection =
  | "left"
  | "right"
  | "up"
  | "down"
  | "horizontal"
  | "vertical";

export type LineStroke = {
  color: string;
  width: number;
};

/** Authoring-time line (JSON / LLM) */
export type LineDefinition = {
  /** Shorthand endpoints when `from` / `to` omitted */
  direction?: LineDirection;
  from?: NormalizedPoint;
  to?: NormalizedPoint;
  stroke: LineStroke;
  /** Dash pattern in canvas px, e.g. [6, 4] */
  dash?: number[];
};

export type ArrowHeadType = "triangle" | "chevron";

/** Authoring-time arrow — line plus head */
export type ArrowDefinition = LineDefinition & {
  head?: ArrowHeadType;
  /** Head size in canvas px; defaults from stroke width */
  headSize?: number;
};

/** Resolved connector geometry in bbox-local canvas px */
export type ConnectorRenderStyles = {
  connectorKind: "line" | "arrow";
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  stroke: LineStroke;
  dashArray?: string;
  head?: ArrowHeadType;
  headSize: number;
};
