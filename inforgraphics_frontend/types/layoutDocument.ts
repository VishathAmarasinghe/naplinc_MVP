export type CanvasPreset = "linkedin_1_1" | "linkedin_4_5";

export type SafeArea = {
  top: number;
  right: number;
  bottom: number;
  left: number;
};

export type CanvasGrid = {
  columns: number;
  rows: number;
  gutter: number;
};

export type CanvasConfig = {
  widthPx: number;
  heightPx: number;
  safeArea: SafeArea;
  grid: CanvasGrid;
};

import type { DesignThemeTokens } from "@/lib/theme/designColors";
import type { CardDefinition } from "./cardStyles";
import type { ArrowDefinition, LineDefinition } from "./connectorStyles";
import type { IconDefinition } from "./iconStyles";
import type { ShapeDefinition } from "./shapeStyles";
import type { TextAlign, TextTypography, TextVariant } from "./textTypography";

export type { TextAlign, TextTypography, TextTransform, TextVariant } from "./textTypography";
export type {
  ArrowDefinition,
  ArrowHeadType,
  LineDefinition,
  LineDirection,
  LineStroke,
  NormalizedPoint,
} from "./connectorStyles";
export type { CardDefinition, CardLayout, CardSemantic, CardVariant } from "./cardStyles";
export type { IconDefinition } from "./iconStyles";
export type {
  BorderType,
  DepthVariant,
  FillVariant,
  ShapeDefinition,
  ShapeStroke,
  ShapeType,
} from "./shapeStyles";

export type GridPlacement = {
  colStart: number;
  colSpan: number;
  rowStart: number;
  rowSpan: number;
};

export type LayoutComponent = {
  kind: "text" | "icon" | "image" | "line" | "arrow" | "shape" | "spacer";
  /** Semantic role — used for auto sizing when `typography.variant` is omitted */
  role?: TextVariant;
  content?: string;
  /** Structured icon for LLM / editor (preferred). */
  icon?: IconDefinition;
  /** Legacy shorthand: `prefix:name` (e.g. `material-symbols:speed`). */
  iconId?: string;
  /** @deprecated Prefer `typography.textAlign` */
  align?: TextAlign;
  typography?: TextTypography;
  /** Required when `kind === "shape"` */
  shape?: ShapeDefinition;
  /** Required when `kind === "line"` */
  line?: LineDefinition;
  /** Required when `kind === "arrow"` */
  arrow?: ArrowDefinition;
};

export type SectionKey =
  | "hero"
  | "comparison"
  | "stats"
  | "features"
  | "footer"
  | "cta"
  | string;

export type LayoutNode = {
  id: string;
  type: "stack" | "section" | "row" | "column" | "grid" | "frame" | "card" | "component";
  /** Semantic section id for LLM / editor (not rendered) */
  sectionKey?: SectionKey;
  grid?: GridPlacement;
  subgrid?: { columns: number; rows: number };
  layout?: "row" | "column";
  gap?: number;
  /**
   * Card preset (use with `type: "card"` or `type: "frame"`).
   * Sets visual variant, semantic pattern, and inner layout.
   */
  card?: CardDefinition;
  /** Background shape; omitted when `card.variant` supplies a preset */
  background?: ShapeDefinition;
  /** Inner padding in design px (icons/text laid out inside padded subgrid) */
  padding?: number;
  component?: LayoutComponent;
  children?: LayoutNode[];
};

export type LayoutDesignSystemFonts = {
  headingFontFamily: string;
  headingFontWeight: string;
  bodyFontFamily: string;
  bodyFontWeight: string;
};

/** Color palette + font pairing persisted with the layout JSON. */
export type LayoutDesignSystem = {
  colorPresetId: string;
  colorPresetName?: string;
  fontComboId: string;
  fontComboLabel?: string;
  colors: DesignThemeTokens;
  fonts: LayoutDesignSystemFonts;
};

export type LayoutDocument = {
  schemaVersion: 1;
  meta: {
    title: string;
    canvasPreset: CanvasPreset;
    designSystem?: LayoutDesignSystem;
    storyArchetypeId?: string;
    storyArchetypeLabel?: string;
  };
  canvas: CanvasConfig;
  root: LayoutNode;
};

export type ContentBox = {
  x: number;
  y: number;
  width: number;
  height: number;
};
