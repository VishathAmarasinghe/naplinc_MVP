import type { CanvasPreset } from "@/lib/canvas/presets";
import type { TextPadding } from "@/lib/sceneGraph/types";

export type DesignDocumentVersion = "1.0";

export type DesignCanvas = {
  width: number;
  height: number;
  background: string;
};

export type DesignTokenStyles = {
  fonts?: Record<string, string>;
  colors?: Record<string, string>;
};

export type DesignLayoutBox = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type DesignLayoutMode = "absolute" | "flex" | "grid";

export type DesignFlexLayout = {
  direction: string;
  wrap: string;
  justifyContent: string;
  alignItems: string;
  alignContent: string;
  gapPx: number | null;
  rowGapPx: number | null;
  columnGapPx: number | null;
};

export type DesignGridLayout = {
  templateColumns: string;
  templateRows: string;
  autoFlow: string;
  justifyItems: string;
  alignItems: string;
  justifyContent: string;
  alignContent: string;
  gapPx: number | null;
  rowGapPx: number | null;
  columnGapPx: number | null;
  templateColumnTracksPx?: number[];
  templateRowTracksPx?: number[];
};

export type DesignFill =
  | { type: "solid"; color: string }
  | { type: "raw-background-image"; value: string };

export type DesignStroke = {
  color: string;
  width: number;
};

export type DesignShadow = {
  value: string;
};

export type DesignClip = {
  overflowHidden?: boolean;
  /** Uniform radius for MVP; later we can store per-corner. */
  borderRadiusPx?: number;
};

export type DesignTextStyle = {
  fontFamily: string;
  fontSize: number;
  fontWeight: string | number;
  lineHeight: number | null;
  letterSpacing: string;
  textTransform: string;
  color: string;
  textAlign: string;
  background?: string;
  padding?: TextPadding;
  borderRadius?: number;
  display?: string;
};

export type DesignTextRun = {
  text: string;
  style: Partial<DesignTextStyle>;
};

export type DesignBaseNode = {
  id: string;
  name?: string;
  visible: boolean;
  locked: boolean;
  layout: DesignLayoutBox;
  /** Absolute artboard bbox from the iframe snapshot (useful for diagnostics). */
  measured: DesignLayoutBox;
};

export type DesignFrameNode = DesignBaseNode & {
  type: "frame" | "group";
  layoutMode: DesignLayoutMode;
  flex?: DesignFlexLayout;
  grid?: DesignGridLayout;
  fills?: DesignFill[];
  strokes?: DesignStroke[];
  shadows?: DesignShadow[];
  clip?: DesignClip;
  children: DesignNode[];
};

export type DesignTextNode = DesignBaseNode & {
  type: "text";
  content: string;
  style: DesignTextStyle;
  /** Optional box visuals for badge-like text nodes (Phase 3.5). */
  fills?: DesignFill[];
  clip?: DesignClip;
  /** Rich text runs (Phase 5). */
  runs?: DesignTextRun[];
};

export type DesignImageNode = DesignBaseNode & {
  type: "image";
  src: string;
  objectFit?: string;
};

export type DesignNode = DesignFrameNode | DesignTextNode | DesignImageNode;

export type DesignDocument = {
  type: "document";
  id: string;
  version: DesignDocumentVersion;
  canvas: DesignCanvas;
  styles?: DesignTokenStyles;
  nodes: DesignNode[];
  meta: {
    preset: CanvasPreset;
    createdAt: string;
    source: "html-css";
  };
};

