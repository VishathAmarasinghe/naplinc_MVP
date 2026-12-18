import {
  applyThemeToShapeDefinition,
} from "@/lib/theme/tintShapeForTheme";
import type { DesignThemeTokens } from "@/lib/theme/designColors";
import type { CardDefinition, CardLayout, CardSemantic, CardVariant } from "@/types/cardStyles";
import type { LayoutNode } from "@/types/layoutDocument";
import {
  applyCardLayoutToChildren,
  inferCardLayoutFromChildren,
} from "./cardLayouts";
import {
  getCardVariantPreset,
  mergeShapeDefinition,
} from "./cardPresets";

export type ResolvedCardFrame = {
  background: NonNullable<LayoutNode["background"]>;
  padding?: number;
  subgrid: { columns: number; rows: number };
  layout: CardLayout;
  semantic: CardSemantic;
  variant: CardVariant;
  children: LayoutNode[];
};

function resolveVariant(card?: CardDefinition): CardVariant {
  if (card?.variant) return card.variant;
  if (card?.semantic === "statistic") return "statistic";
  if (card?.semantic === "feature") return "feature";
  if (card?.semantic === "image") return "image";
  if (card?.semantic === "split") return "split";
  return "flat";
}

function resolveSemantic(card?: CardDefinition, variant?: CardVariant): CardSemantic {
  if (card?.semantic) return card.semantic;
  if (variant === "statistic") return "statistic";
  if (variant === "feature") return "feature";
  if (variant === "image") return "image";
  if (variant === "split") return "split";
  return "generic";
}

/**
 * Normalizes `type: "card" | "frame"` nodes: preset background, subgrid, padding, auto-layout children.
 */
export function resolveCardFrame(
  node: LayoutNode,
  theme?: DesignThemeTokens
): ResolvedCardFrame | null {
  if (node.type !== "frame" && node.type !== "card") {
    return null;
  }

  if (!node.card && !node.background) {
    return null;
  }

  const variant = resolveVariant(node.card);
  const preset = getCardVariantPreset(variant);
  const semantic = resolveSemantic(node.card, variant);

  let background = mergeShapeDefinition(preset.background, node.background);
  if (theme) {
    background = applyThemeToShapeDefinition(background, theme, variant);
  }
  const padding = node.padding ?? preset.padding;
  const subgrid = node.subgrid ?? preset.subgrid ?? { columns: 4, rows: 4 };

  const layout =
    node.card?.layout ??
    preset.defaultLayout ??
    inferCardLayoutFromChildren(node.children ?? [], semantic);

  const children = applyCardLayoutToChildren(
    node.children ?? [],
    layout,
    semantic,
    subgrid
  );

  return {
    background,
    padding,
    subgrid,
    layout,
    semantic,
    variant,
    children,
  };
}
