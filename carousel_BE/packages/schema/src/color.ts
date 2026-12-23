export type Hex = `#${string}`;
export type Rgb = { r: number; g: number; b: number };

const HEX_RE = /^#[0-9A-Fa-f]{6}$/;

export function isHex(s: unknown): s is Hex {
  return typeof s === 'string' && HEX_RE.test(s);
}

export function hexToRgb(hex: Hex | string): Rgb {
  if (!isHex(hex)) throw new Error(`not a 6-digit hex colour: ${hex}`);
  const n = parseInt(hex.slice(1), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export function rgbToHex({ r, g, b }: Rgb): Hex {
  const part = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${part(r)}${part(g)}${part(b)}`.toUpperCase() as Hex;
}

/** Mix two colours; `t` is the share of `b` (0 = a, 1 = b), rounded per channel. */
export function mix(a: Hex | string, b: Hex | string, t: number): Hex {
  const x = hexToRgb(a);
  const y = hexToRgb(b);
  const m = (p: number, q: number) => Math.round(p * (1 - t) + q * t);
  return rgbToHex({ r: m(x.r, y.r), g: m(x.g, y.g), b: m(x.b, y.b) });
}

/** WCAG 2.x relative luminance, 0 (black) to 1 (white). */
export function relativeLuminance(hex: Hex | string): number {
  const { r, g, b } = hexToRgb(hex);
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function contrastRatio(a: Hex | string, b: Hex | string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
