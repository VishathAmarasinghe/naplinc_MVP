import type { CSSProperties } from "react";
import type {
  CornerRadius,
  SceneEffect,
  SceneFill,
  SceneGraphNode,
  SceneTextStyle,
  TextPadding,
} from "./types";

export const SCENE_GRAPH_BASE_FONT =
  'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

function normalizeFontFamily(fontFamily: string): string {
  const raw = (fontFamily ?? "").trim();
  if (!raw) return SCENE_GRAPH_BASE_FONT;

  const primary = raw.split(",")[0]?.trim().replace(/['"]/g, "").toLowerCase();
  if (primary === "times" || primary === "times new roman") {
    return SCENE_GRAPH_BASE_FONT;
  }

  const lower = raw.toLowerCase();
  const alreadyHasSystemStack =
    lower.includes("system-ui") ||
    lower.includes("-apple-system") ||
    lower.includes("blinkmacsystemfont") ||
    lower.includes("segoe ui") ||
    lower.includes("roboto");

  if (alreadyHasSystemStack) return raw;
  return `${raw}, ${SCENE_GRAPH_BASE_FONT}`;
}

export function fillToBackground(
  fills: SceneFill[] | undefined
): string | undefined {
  if (!fills?.length) return undefined;

  const layers = fills.map((fill) => {
    if (fill.type === "solid") return fill.color;
    if (fill.type === "raw-background-image") return fill.value;
    if (fill.type === "linear-gradient") {
      const stops = fill.stops
        .map((s) => `${s.color} ${Math.round(s.position * 100)}%`)
        .join(", ");
      return `linear-gradient(${fill.angle}deg, ${stops})`;
    }
    return "transparent";
  });

  return layers.join(", ");
}

export function documentBackgroundStyle(
  background: SceneFill | undefined
): string | undefined {
  if (!background) return undefined;
  return fillToBackground([background]);
}

export function cornerRadiusToCss(
  radius: CornerRadius | undefined
): string | undefined {
  if (!radius) return undefined;
  const { topLeft, topRight, bottomRight, bottomLeft } = radius;
  if (
    topLeft === topRight &&
    topRight === bottomRight &&
    bottomRight === bottomLeft
  ) {
    return `${topLeft}px`;
  }
  return `${topLeft}px ${topRight}px ${bottomRight}px ${bottomLeft}px`;
}

export function effectsToBoxShadow(
  effects: SceneEffect[] | undefined
): string | undefined {
  if (!effects?.length) return undefined;
  return effects
    .filter((e) => e.type === "shadow")
    .map((e) => `${e.x}px ${e.y}px ${e.blur}px ${e.spread}px ${e.color}`)
    .join(", ");
}

export function strokeToBorder(node: SceneGraphNode): CSSProperties {
  const stroke = node.strokes?.[0];
  if (!stroke) return {};
  return {
    border: `${stroke.width}px solid ${stroke.color}`,
    boxSizing: "border-box",
  };
}

/** Approximate when computed line-height was CSS `normal` (P3.1). */
export function resolvedLineHeightCss(style: SceneTextStyle): string {
  if (style.lineHeight != null && style.lineHeight > 0) {
    return `${style.lineHeight}px`;
  }
  const size = style.fontSize > 0 ? style.fontSize : 16;
  return `${Math.round(size * 1.2)}px`;
}

export function paddingToCss(padding: TextPadding | undefined): string | undefined {
  if (!padding) return undefined;
  const [top, right, bottom, left] = padding;
  if (top === right && right === bottom && bottom === left) {
    return `${top}px`;
  }
  return `${top}px ${right}px ${bottom}px ${left}px`;
}

export function isTextHighlightStyle(style: SceneTextStyle): boolean {
  return Boolean(style.background);
}

export function textStyleToCss(style: SceneTextStyle): CSSProperties {
  return {
    fontFamily: normalizeFontFamily(style.fontFamily),
    fontWeight: style.fontWeight,
    fontSize: `${style.fontSize}px`,
    lineHeight: resolvedLineHeightCss(style),
    letterSpacing: style.letterSpacing,
    textTransform: style.textTransform as CSSProperties["textTransform"],
    color: style.color,
    textAlign: style.textAlign as CSSProperties["textAlign"],
  };
}

/** Chip / highlight text: background + padding on the glyph box */
export function textHighlightStyleToCss(style: SceneTextStyle): CSSProperties {
  return {
    ...textStyleToCss(style),
    display: "inline-block",
    background: style.background,
    padding: paddingToCss(style.padding),
    borderRadius: style.borderRadius ? `${style.borderRadius}px` : undefined,
    width: "max-content",
    maxWidth: "100%",
    boxSizing: "border-box",
  };
}

export function nodeBoxStyle(node: SceneGraphNode): CSSProperties {
  return {
    position: "absolute",
    left: node.x,
    top: node.y,
    width: node.width,
    height: node.height,
    zIndex: node.zIndex,
    opacity: node.opacity,
    transform: node.rotation ? `rotate(${node.rotation}deg)` : undefined,
    overflow: node.clipContent ? "hidden" : undefined,
    borderRadius: cornerRadiusToCss(node.cornerRadius),
    background: fillToBackground(node.fills),
    boxShadow: effectsToBoxShadow(node.effects),
    ...strokeToBorder(node),
  };
}
