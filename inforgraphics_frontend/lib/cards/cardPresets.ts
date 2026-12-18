import type { CardPreset, CardVariant } from "@/types/cardStyles";
import type { ShapeDefinition } from "@/types/shapeStyles";

const CORNER_MD = { radius: 16 } as const;
const CORNER_SM = { radius: 12 } as const;

export const CARD_VARIANT_PRESETS: Record<CardVariant, CardPreset> = {
  flat: {
    background: {
      type: "rectangle",
      fill: { variant: "solid", color: "#F8FAFC" },
      corners: CORNER_MD,
      depth: { variant: "flat" },
    },
    padding: 12,
    subgrid: { columns: 4, rows: 4 },
    defaultLayout: "vertical",
  },
  elevated: {
    background: {
      type: "rectangle",
      fill: { variant: "solid", color: "#EEF2FF" },
      corners: CORNER_MD,
      depth: { variant: "shadow", elevation: 1 },
    },
    padding: 12,
    subgrid: { columns: 4, rows: 4 },
    defaultLayout: "vertical",
  },
  glass: {
    background: {
      type: "rectangle",
      fill: { variant: "solid", color: "rgba(255, 255, 255, 0.55)" },
      stroke: { style: "solid", color: "rgba(99, 102, 241, 0.35)", width: 1 },
      corners: CORNER_MD,
      depth: { variant: "flat" },
    },
    padding: 12,
    subgrid: { columns: 4, rows: 4 },
    defaultLayout: "vertical",
  },
  outline: {
    background: {
      type: "rectangle",
      fill: { variant: "transparent" },
      stroke: { style: "solid", color: "#6366F1", width: 2 },
      corners: CORNER_SM,
      depth: { variant: "flat" },
    },
    padding: 12,
    subgrid: { columns: 4, rows: 4 },
    defaultLayout: "vertical",
  },
  gradient: {
    background: {
      type: "pill",
      fill: {
        variant: "gradient",
        angle: 90,
        stops: [
          { offset: 0, color: "#F8FAFC" },
          { offset: 1, color: "#E2E8F0" },
        ],
      },
      depth: { variant: "flat" },
    },
    padding: 12,
    subgrid: { columns: 4, rows: 4 },
    defaultLayout: "vertical",
  },
  split: {
    background: {
      type: "rectangle",
      fill: { variant: "solid", color: "#FFFFFF" },
      stroke: { style: "solid", color: "#E2E8F0", width: 1 },
      corners: CORNER_MD,
      depth: { variant: "flat" },
    },
    padding: 10,
    subgrid: { columns: 6, rows: 4 },
    defaultLayout: "horizontal",
  },
  image: {
    background: {
      type: "rectangle",
      fill: { variant: "solid", color: "#F1F5F9" },
      corners: CORNER_MD,
      depth: { variant: "shadow", elevation: 1 },
    },
    padding: 10,
    subgrid: { columns: 4, rows: 6 },
    defaultLayout: "vertical",
  },
  statistic: {
    background: {
      type: "rectangle",
      fill: { variant: "solid", color: "#EEF2FF" },
      corners: CORNER_MD,
      depth: { variant: "shadow", elevation: 1 },
    },
    padding: 12,
    subgrid: { columns: 4, rows: 4 },
    defaultLayout: "vertical",
  },
  feature: {
    background: {
      type: "rectangle",
      fill: { variant: "solid", color: "#FFFFFF" },
      stroke: { style: "solid", color: "#E2E8F0", width: 1 },
      corners: CORNER_MD,
      depth: { variant: "flat" },
    },
    padding: 12,
    subgrid: { columns: 6, rows: 4 },
    defaultLayout: "horizontal",
  },
};

export function getCardVariantPreset(variant: CardVariant): CardPreset {
  return CARD_VARIANT_PRESETS[variant];
}

/** Deep-merge shape overrides (explicit `background` wins over preset). */
export function mergeShapeDefinition(
  base: ShapeDefinition,
  override?: ShapeDefinition
): ShapeDefinition {
  if (!override) return base;
  return {
    ...base,
    ...override,
    fill: override.fill ?? base.fill,
    stroke: override.stroke ?? base.stroke,
    corners: override.corners ?? base.corners,
    depth: override.depth ?? base.depth,
  };
}
