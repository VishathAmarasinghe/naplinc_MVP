import type { ShapeDefinition } from "./shapeStyles";

/** Layout JSON: a shape-backed container; children are laid out in `subgrid` inside padded bounds. */
export type FrameNodeMeta = {
  background: ShapeDefinition;
  /** Inner inset from frame edge in design px (default applied in compiler). */
  padding?: number;
};

import type { CardLayout, CardSemantic, CardVariant } from "./cardStyles";

export type FrameRenderStyles = {
  clip: true;
  borderRadiusPx: number;
  paddingPx: number;
  cardVariant?: CardVariant;
  cardSemantic?: CardSemantic;
  cardLayout?: CardLayout;
};
