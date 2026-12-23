import type { ArtboardBBox } from "@/lib/htmlLayoutEngine/types";
import type { CanvasPreset } from "@/lib/canvas/presets";

export type DomSnapshotNodeKind = "text" | "container" | "image" | "unknown";

export type TypographyStyles = {
  fontFamily: string;
  fontSizePx: number;
  fontWeight: string;
  lineHeightPx: number | null;
  color: string;
  textAlign: string;
  letterSpacing: string;
  textTransform: string;
};

export type TextRun = {
  /** Raw segment text; may include \\n when originating from <br>. */
  text: string;
  typography: TypographyStyles;
};

export type BoxVisualStyles = {
  backgroundColor: string;
  /** Raw computed background-image (gradients, etc.) */
  backgroundImage: string | null;
  paddingTopPx: number;
  paddingRightPx: number;
  paddingBottomPx: number;
  paddingLeftPx: number;
  borderRadiusPx: number;
  borderTopLeftRadiusPx: number;
  borderTopRightRadiusPx: number;
  borderBottomRightRadiusPx: number;
  borderBottomLeftRadiusPx: number;
  boxShadow: string | null;
  borderWidthPx: number;
  borderColor: string;
  borderStyle: string;
};

export type ImageStyles = {
  src: string;
  objectFit: string;
};

export type LayoutComputedStyles = {
  position: string;
  display: string;
  zIndex: string;
  overflow: string;
  overflowX: string;
  overflowY: string;
  transform: string;
  /**
   * Layout metadata extracted from computed styles.
   * This is intentionally class-name agnostic: it describes what the browser applied
   * (flex/grid rules, alignment, gaps), not which selector produced it.
   */
  layout?: {
    /** Computed `display` (duplicated here for convenience when building nested docs). */
    display: string;
    /** Present when computed `display` is `flex` or `inline-flex`. */
    flex?: {
      direction: string;
      wrap: string;
      justifyContent: string;
      alignItems: string;
      alignContent: string;
      rowGapPx: number | null;
      columnGapPx: number | null;
      gapPx: number | null;
    };
    /** Present when computed `display` is `grid` or `inline-grid`. */
    grid?: {
      templateColumns: string;
      templateRows: string;
      autoFlow: string;
      justifyItems: string;
      alignItems: string;
      justifyContent: string;
      alignContent: string;
      rowGapPx: number | null;
      columnGapPx: number | null;
      gapPx: number | null;
      /**
       * Best-effort parsed px tracks from computed template columns/rows.
       * Only includes tokens that are simple `Npx`. Complex constructs (minmax, fit-content, etc.)
       * will not appear here and should be handled by later phases.
       */
      templateColumnTracksPx?: number[];
      templateRowTracksPx?: number[];
    };
  };
};

export type DomComputedStyles = LayoutComputedStyles & {
  typography?: TypographyStyles;
  box?: BoxVisualStyles;
  image?: ImageStyles;
};

export type DomSnapshotNode = {
  id: string;
  tagName: string;
  /** From data-type attribute */
  type: string | null;
  kind: DomSnapshotNodeKind;
  bbox: ArtboardBBox;
  parentId: string | null;
  childrenIds: string[];
  /** Present for text-like nodes */
  text?: string;
  /** Optional rich runs for nested text markup (Phase 5). */
  textRuns?: TextRun[];
  computed: DomComputedStyles;
};

export type DomSnapshotTreeNode = {
  id: string;
  children: DomSnapshotTreeNode[];
};

export type DomSnapshot = {
  schemaVersion: 1;
  preset: CanvasPreset;
  widthPx: number;
  heightPx: number;
  stabilizationMs?: number;
  rootId: string;
  /** Flat index for lookup and Phase 3 conversion */
  nodes: DomSnapshotNode[];
  /** Hierarchy for debugging and tree-aware conversion */
  tree: DomSnapshotTreeNode;
};
