import type { CSSProperties } from "react";
import type { DesignFill, DesignTextStyle } from "./types";

export const DESIGN_DOCUMENT_BASE_FONT =
  'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

function normalizeFontFamily(fontFamily: string | undefined): string {
  const raw = (fontFamily ?? "").trim();
  if (!raw) return DESIGN_DOCUMENT_BASE_FONT;
  return raw.toLowerCase().includes("system-ui")
    ? raw
    : `${raw}, ${DESIGN_DOCUMENT_BASE_FONT}`;
}

export function fillsToBackground(fills: DesignFill[] | undefined): string | undefined {
  if (!fills?.length) return undefined;
  const layers = fills.map((f) => (f.type === "solid" ? f.color : f.value));
  return layers.join(", ");
}

export function paddingToCss(
  padding: [number, number, number, number] | undefined
): string | undefined {
  if (!padding) return undefined;
  const [t, r, b, l] = padding;
  if (t === r && r === b && b === l) return `${t}px`;
  return `${t}px ${r}px ${b}px ${l}px`;
}

export function textStyleToCss(style: DesignTextStyle): CSSProperties {
  return {
    fontFamily: normalizeFontFamily(style.fontFamily),
    fontWeight: style.fontWeight,
    fontSize: `${style.fontSize}px`,
    lineHeight: style.lineHeight == null ? undefined : `${style.lineHeight}px`,
    letterSpacing: style.letterSpacing,
    textTransform: style.textTransform as CSSProperties["textTransform"],
    color: style.color,
    textAlign: style.textAlign as CSSProperties["textAlign"],
  };
}

export function partialTextStyleToCss(
  partial: Partial<DesignTextStyle> | undefined
): CSSProperties {
  if (!partial) return {};
  return {
    fontFamily: partial.fontFamily ? normalizeFontFamily(partial.fontFamily) : undefined,
    fontWeight: partial.fontWeight,
    fontSize: partial.fontSize != null ? `${partial.fontSize}px` : undefined,
    lineHeight:
      partial.lineHeight == null ? undefined : `${partial.lineHeight}px`,
    letterSpacing: partial.letterSpacing,
    textTransform: partial.textTransform as CSSProperties["textTransform"],
    color: partial.color,
    textAlign: partial.textAlign as CSSProperties["textAlign"],
  };
}

