/**
 * Our own patterns, textures and decorations: the one place the canvas, the export and the agents take them from. All of
 * them are drawn here; none comes from a collection with a licence.
 */

/** One tile in slide pixels at size 1. `C` stands for the colour. The first eight are the ones shown first. */
export type Pattern = { slug: string; name: string; w: number; h: number; tile: string };

const line = (d: string, width: number, more = '') => `<path d='${d}' fill='none' stroke='C' stroke-width='${width}'${more}/>`;
const disc = (x: number, y: number, r: number) => `<circle cx='${x}' cy='${y}' r='${r}' fill='C'/>`;
const ring = (x: number, y: number, r: number, width = 2.5) => `<circle cx='${x}' cy='${y}' r='${r}' fill='none' stroke='C' stroke-width='${width}'/>`;
const ROUND = ` stroke-linecap='round' stroke-linejoin='round'`;
/** A star with four points and hollow sides. */
const spark = (x: number, y: number, r: number) => `<path d='M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z' fill='C'/>`;

export const PATTERNS = [
  { slug: 'grid', name: 'Grid', w: 60, h: 60, tile: line('M30 0V60M0 30H60', 2) },
  { slug: 'dots', name: 'Dots', w: 40, h: 40, tile: disc(20, 20, 3.5) },
  { slug: 'diagonal', name: 'Diagonal lines', w: 40, h: 40, tile: line('M-10 10L10 -10M-10 50L50 -10M30 50L50 30', 4) },
  { slug: 'waves', name: 'Waves', w: 120, h: 40, tile: line('M-60 20Q-30 40 0 20T60 20T120 20T180 20', 3) },
  { slug: 'plus', name: 'Plus signs', w: 64, h: 64, tile: line('M32 22V42M22 32H42', 3, ROUND) },
  { slug: 'graph', name: 'Graph paper', w: 120, h: 120, tile: `<g opacity='.45'>${line('M12 0V120M36 0V120M84 0V120M108 0V120M0 12H120M0 36H120M0 84H120M0 108H120', 1.5)}</g>${line('M60 0V120M0 60H120', 2.5)}` },
  { slug: 'confetti', name: 'Confetti', w: 180, h: 180, tile: `${line('M24 30L42 18M120 24L128 44M70 84L92 88M150 100L140 120M28 130L44 146M98 150L118 144', 7, ROUND)}${disc(78, 34, 5)}${disc(154, 62, 5)}${disc(34, 82, 5)}${disc(74, 122, 5)}${disc(156, 156, 5)}` },
  { slug: 'rings', name: 'Rings', w: 140, h: 140, tile: [16, 34, 52].map((r) => ring(70, 70, r)).join('') },
  { slug: 'lines', name: 'Ruled paper', w: 60, h: 60, tile: line('M0 30H60', 2) },
  { slug: 'stripes', name: 'Stripes', w: 80, h: 80, tile: `<rect x='20' width='40' height='80' fill='C'/>` },
  { slug: 'zigzag', name: 'Zigzag', w: 60, h: 44, tile: line('M-15 7L0 37L30 7L60 37L75 7', 3, ` stroke-linejoin='round'`) },
  { slug: 'checks', name: 'Checks', w: 96, h: 96, tile: `<path d='M0 0H48V48H0ZM48 48H96V96H48Z' fill='C'/>` },
  { slug: 'triangles', name: 'Triangles', w: 80, h: 70, tile: line('M0 0H80M0 70L40 0L80 70M0 70H80', 2) },
  { slug: 'honeycomb', name: 'Honeycomb', w: 72, h: 126, tile: line('M36 0L72 21V63L36 84L0 63V21ZM36 84V126', 2.5) },
  { slug: 'scales', name: 'Scales', w: 96, h: 96, tile: line('M0 0A48 48 0 0 0 96 0M-48 48A48 48 0 0 0 48 48A48 48 0 0 0 144 48', 2.5) },
  { slug: 'diamonds', name: 'Diamonds', w: 72, h: 108, tile: line('M36 0L72 54L36 108L0 54Z', 2.5) },
  { slug: 'crosses', name: 'Crosses', w: 64, h: 64, tile: line('M24 24L40 40M40 24L24 40', 3, ROUND) },
  { slug: 'dashes', name: 'Dashes', w: 96, h: 56, tile: line('M12 14H44M60 42H92', 4, ROUND) },
  { slug: 'bricks', name: 'Bricks', w: 112, h: 80, tile: line('M0 20H112M0 60H112M28 20V60M84 -20V20M84 60V100', 2.5) },
  { slug: 'sparkles', name: 'Sparkles', w: 150, h: 150, tile: `${spark(42, 44, 22)}${spark(112, 104, 14)}${spark(118, 32, 7)}${spark(36, 118, 7)}` },
  { slug: 'bubbles', name: 'Bubbles', w: 190, h: 190, tile: `${ring(54, 56, 30)}${ring(140, 44, 14)}${ring(130, 128, 38)}${ring(46, 142, 20)}${ring(92, 88, 8)}` },
  { slug: 'contours', name: 'Contour lines', w: 240, h: 150, tile: line([15, 45, 75, 105, 135].map((y) => `M-60 ${y}C-30 ${y - 26} 30 ${y - 26} 60 ${y}S150 ${y + 26} 180 ${y}S270 ${y - 26} 300 ${y}`).join(''), 2) },
] as const satisfies readonly Pattern[];
export type PatternSlug = (typeof PATTERNS)[number]['slug'];
export const PATTERN_SLUGS = PATTERNS.map((p) => p.slug) as [PatternSlug, ...PatternSlug[]];

/** Where a pattern goes away: at a side, in a corner, or in the middle. */
export const FADES = ['top-left', 'top', 'top-right', 'left', 'middle', 'right', 'bottom-left', 'bottom', 'bottom-right'] as const;
export type Fade = (typeof FADES)[number];

/** Noise that the browser works out, the same every time. `x`, `y`: how fine it is; `cut`, `gain`: how much of it is left. */
export type Texture = { slug: string; name: string; x: number; y: number; octaves: number; gain: number; cut: number };
export const TEXTURES = [
  { slug: 'grain', name: 'Grain', x: 0.8, y: 0.8, octaves: 2, gain: 2.4, cut: -0.9 },
  { slug: 'paper', name: 'Paper', x: 0.045, y: 0.045, octaves: 5, gain: 2.6, cut: -1 },
  { slug: 'brushed', name: 'Brushed', x: 0.004, y: 0.45, octaves: 2, gain: 3, cut: -1.2 },
  { slug: 'speckles', name: 'Speckles', x: 0.22, y: 0.22, octaves: 1, gain: 14, cut: -9.4 },
  { slug: 'clouds', name: 'Clouds', x: 0.0037, y: 0.0037, octaves: 3, gain: 3, cut: -1.1 },
] as const satisfies readonly Texture[];
export type TextureSlug = (typeof TEXTURES)[number]['slug'];
export const TEXTURE_SLUGS = TEXTURES.map((t) => t.slug) as [TextureSlug, ...TextureSlug[]];
/** Side of the square a texture is made of; it repeats without a seam. */
export const TEXTURE_TILE = 540;
