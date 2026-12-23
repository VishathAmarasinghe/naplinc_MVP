/** Parse a CSS length in px; returns null if not a simple px value. */
export function parsePx(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed || trimmed === "auto" || trimmed === "normal") return null;
  if (trimmed.endsWith("px")) {
    const n = parseFloat(trimmed);
    return Number.isFinite(n) ? n : null;
  }
  const n = parseFloat(trimmed);
  if (Number.isFinite(n) && /^-?\d+(\.\d+)?$/.test(trimmed)) {
    return n;
  }
  return null;
}

/**
 * Resolve line-height to px when possible (px value or unitless multiplier × fontSize).
 */
export function parseLineHeightPx(
  lineHeight: string,
  fontSizePx: number
): number | null {
  const px = parsePx(lineHeight);
  if (px !== null) return px;
  const unitless = parseFloat(lineHeight);
  if (Number.isFinite(unitless) && fontSizePx > 0) {
    return unitless * fontSizePx;
  }
  return null;
}

/** Use max corner radius as uniform MVP radius. */
export function maxBorderRadiusPx(style: CSSStyleDeclaration): number {
  return Math.max(
    parsePx(style.borderTopLeftRadius) ?? 0,
    parsePx(style.borderTopRightRadius) ?? 0,
    parsePx(style.borderBottomRightRadius) ?? 0,
    parsePx(style.borderBottomLeftRadius) ?? 0
  );
}

export function isTransparentColor(color: string): boolean {
  const c = color.trim().toLowerCase();
  return (
    c === "transparent" ||
    c === "rgba(0, 0, 0, 0)" ||
    c === "rgba(0,0,0,0)"
  );
}

export function hasVisibleBackground(style: CSSStyleDeclaration): boolean {
  const bg = style.backgroundColor;
  if (!bg || isTransparentColor(bg)) return false;
  return true;
}

export function hasVisibleBoxShadow(boxShadow: string): boolean {
  return Boolean(boxShadow && boxShadow !== "none");
}
