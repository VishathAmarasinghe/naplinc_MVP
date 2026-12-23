export type SceneNodeType = "frame" | "group" | "shape" | "text" | "image";

export type SceneFill =
  | { type: "solid"; color: string }
  | {
      type: "linear-gradient";
      angle: number;
      stops: { color: string; position: number }[];
    }
  | { type: "raw-background-image"; value: string };

export type SceneStroke = {
  color: string;
  width: number;
  position: "inside" | "center" | "outside";
};

export type SceneEffect = {
  type: "shadow";
  x: number;
  y: number;
  blur: number;
  spread: number;
  color: string;
};

export type CornerRadius = {
  topLeft: number;
  topRight: number;
  bottomRight: number;
  bottomLeft: number;
};

/** CSS padding order: top, right, bottom, left */
export type TextPadding = [number, number, number, number];

export type SceneTextStyle = {
  fontFamily: string;
  fontWeight: string | number;
  fontSize: number;
  lineHeight: number | null;
  letterSpacing: string;
  textTransform: string;
  color: string;
  textAlign: string;
  /** Text highlight / chip fill (not node-level shape fill) */
  background?: string;
  padding?: TextPadding;
  /** Uniform corner radius for chips; per-corner uses CornerRadius on node */
  borderRadius?: number;
  /** From computed display (e.g. inline-block for highlights) */
  display?: string;
};

export type SceneGraphDocument = {
  id: string;
  name: string;
  width: number;
  height: number;
  background?: SceneFill;
  safeArea: { top: number; right: number; bottom: number; left: number };
  meta: {
    version: string;
    createdAt: string;
    sourcePreset: string;
  };
};

export type SceneGraphNode = {
  id: string;
  type: SceneNodeType;
  name?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  opacity: number;
  visible: boolean;
  locked: boolean;
  zIndex: number;
  children?: string[];
  clipContent?: boolean;
  fills?: SceneFill[];
  strokes?: SceneStroke[];
  effects?: SceneEffect[];
  cornerRadius?: CornerRadius;
  content?: string;
  style?: SceneTextStyle;
  src?: string;
  objectFit?: string;
};

export type SceneGraph = {
  schemaVersion: 1;
  document: SceneGraphDocument;
  nodes: SceneGraphNode[];
};
