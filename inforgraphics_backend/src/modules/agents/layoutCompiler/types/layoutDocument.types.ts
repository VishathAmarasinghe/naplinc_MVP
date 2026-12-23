/**
 * Backend mirror of `inforgraphics_frontend/types/layoutDocument.ts`.
 * Kept structural for Zod validation and deterministic compile.
 */

export type CanvasPreset = "linkedin_1_1" | "linkedin_4_5";

export type GridPlacement = {
  colStart: number;
  colSpan: number;
  rowStart: number;
  rowSpan: number;
};

export type LayoutSubgrid = {
  columns: number;
  rows: number;
};

export type LayoutNode = {
  id: string;
  type: "stack" | "section" | "row" | "column" | "grid" | "frame" | "card" | "component";
  sectionKey?: string;
  grid?: GridPlacement;
  subgrid?: LayoutSubgrid;
  card?: Record<string, unknown>;
  component?: Record<string, unknown>;
  children?: LayoutNode[];
};

export type LayoutDesignSystemFonts = {
  headingFontFamily: string;
  headingFontWeight: string;
  bodyFontFamily: string;
  bodyFontWeight: string;
};

export type LayoutDesignSystem = {
  colorPresetId: string;
  colorPresetName?: string;
  fontComboId: string;
  fontComboLabel?: string;
  colors: {
    background: string;
    surface: string;
    primary: string;
    secondary: string;
    accent: string;
    textPrimary: string;
    textSecondary: string;
    border: string;
    chart: string[];
  };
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
  canvas: {
    widthPx: number;
    heightPx: number;
    safeArea: { top: number; right: number; bottom: number; left: number };
    grid: { columns: 12; rows: 24; gutter: number };
  };
  root: LayoutNode;
};

export type LayoutFinalizePayload = {
  layoutDocument: LayoutDocument;
  chatSummary: string;
};
