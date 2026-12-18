import type { ShapeDefinition } from "./shapeStyles";

/** Visual shell preset for a card (maps to `frame.background`). */
export type CardVariant =
  | "flat"
  | "elevated"
  | "glass"
  | "outline"
  | "gradient"
  | "split"
  | "image"
  | "statistic"
  | "feature";

/** Content pattern — default subgrid + layout hints for the LLM. */
export type CardSemantic =
  | "generic"
  | "statistic"
  | "feature"
  | "split"
  | "image";

/** How children are arranged inside the card subgrid. */
export type CardLayout = "vertical" | "horizontal" | "stack" | "grid";

export type CardDefinition = {
  variant?: CardVariant;
  semantic?: CardSemantic;
  layout?: CardLayout;
};

export type CardPreset = {
  background: ShapeDefinition;
  padding?: number;
  subgrid?: { columns: number; rows: number };
  defaultLayout?: CardLayout;
};
