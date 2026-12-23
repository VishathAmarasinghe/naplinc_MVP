/** Parse rgb/rgba to hex and opacity 0-100 */
export function parseColor(value: string): { hex: string; opacity: number } {
  const v = value.trim();
  if (v.startsWith("#")) {
    const hex = v.length >= 7 ? v.slice(0, 7) : "#000000";
    return { hex, opacity: 100 };
  }
  const rgba = v.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i);
  if (!rgba) return { hex: "#000000", opacity: 100 };
  const r = Math.round(Number(rgba[1]));
  const g = Math.round(Number(rgba[2]));
  const b = Math.round(Number(rgba[3]));
  const a = rgba[4] !== undefined ? Number(rgba[4]) : 1;
  const hex =
    "#" +
    [r, g, b]
      .map((n) => n.toString(16).padStart(2, "0"))
      .join("");
  return { hex, opacity: Math.round(a * 100) };
}

export function isTransparentColor(value: string): boolean {
  const v = value.trim();
  if (!v || v === "transparent") return true;
  const rgba = v.match(
    /rgba?\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+\s*,\s*([\d.]+)\s*\)/i
  );
  if (rgba) return Number(rgba[1]) < 0.01;
  return false;
}

export function parseColorForPicker(
  value: string,
  fallbackHex = "#FFEB3B"
): { hex: string; opacity: number } {
  if (isTransparentColor(value)) {
    return { hex: fallbackHex, opacity: 100 };
  }
  return parseColor(value);
}

export function colorToRgba(hex: string, opacityPercent: number): string {
  const h = hex.replace("#", "");
  const full =
    h.length === 3
      ? h
          .split("")
          .map((c) => c + c)
          .join("")
      : h.padStart(6, "0").slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  const a = Math.min(100, Math.max(0, opacityPercent)) / 100;
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

export function parsePx(value: string): number {
  const n = parseFloat(value);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

/** Largest side from computed margin/padding shorthand (e.g. "0px 0px 12px"). */
export function parseBoxSidesMax(value: string): number {
  const parts = value.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 0;
  return Math.max(...parts.map(parsePx));
}

export function parseFontFamily(value: string): string {
  const first = value.split(",")[0]?.trim() ?? value;
  return first.replace(/^["']|["']$/g, "");
}

export function parseLineHeight(value: string, fontSizePx: number): number {
  if (value.endsWith("px")) return parsePx(value);
  const n = parseFloat(value);
  if (Number.isFinite(n) && fontSizePx > 0) {
    return Math.round(n * 100) / 100;
  }
  return 1.2;
}

export function propDisplay(
  key: string,
  computed: string,
  fontSizePx = 16
): string | number {
  switch (key) {
    case "fontSize":
    case "letterSpacing":
    case "wordSpacing":
    case "borderTopWidth":
    case "borderWidth":
    case "borderRadius":
    case "webkitTextStrokeWidth":
    case "padding":
    case "margin":
    case "gap":
      return parseBoxSidesMax(computed);
    case "fontWeight":
      return parseInt(computed, 10) || 400;
    case "opacity": {
      const n = parseFloat(computed);
      return Number.isFinite(n) ? Math.round(n * 100) : 100;
    }
    case "lineHeight":
      return parseLineHeight(computed, fontSizePx);
    case "fontFamily":
      return parseFontFamily(computed);
    case "color":
    case "backgroundColor":
    case "highlightColor":
    case "borderTopColor":
    case "borderColor":
    case "webkitTextStrokeColor":
      return parseColor(computed).hex;
    default:
      return computed;
  }
}
