import { PATTERNS, TEXTURE_TILE, TEXTURES, type Color, type ElementNode, type Fade, type Filling, type Gradient, type Hex, type PatternLayer, type TextureSlug } from '@vb/schema';
import { resolveValue } from './css.ts';

/** Gradients, patterns and textures as CSS, for a slide, a box or a shape in a drawing. */

type Tokens = Record<string, Hex>;
/** A picture made of SVG is a document of its own and does not know the slide's variables: it gets the colour itself. */
const hexOf = (color: Color, tokens: Tokens): string => (color.startsWith('$') ? tokens[color.slice(1)] ?? '#000000' : color);
const num = (n: number) => String(Math.round(n * 1000) / 1000 + 0);
export const dataUrl = (svg: string) => `url("data:image/svg+xml,${svg.replace(/[%#<>"'&]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}")`;

// ── Gradients ────────────────────────────────────────────────────────────────────────────────────────────────────

/** Every colour with its place, ends included, in order. */
export const stopsOf = (g: Gradient): { color: Color; at: number }[] => [{ color: g.from, at: 0 }, ...[...(g.via ?? [])].sort((a, b) => a.at - b.at), { color: g.to, at: 1 }];

export function gradientCss(g: Gradient, opacity = 1): string {
  const paint = (c: Color) => (opacity < 1 ? `color-mix(in srgb, ${resolveValue(c)} ${num(opacity * 100)}%, transparent)` : resolveValue(c));
  const shape = g.shape ?? 'line';
  const point = `${num((g.at?.x ?? 0.5) * 100)}% ${num((g.at?.y ?? 0.5) * 100)}%`;
  if (shape === 'circle') {
    // There and back again, so that there is no hard line where the circle closes.
    const half = stopsOf(g).map((s) => ({ ...s, at: s.at / 2 }));
    const list = [...half, ...half.slice(0, -1).reverse().map((s) => ({ ...s, at: 1 - s.at }))];
    return `conic-gradient(from ${num(g.angle)}deg at ${point}, ${list.map((s) => `${paint(s.color)} ${num(s.at * 100)}%`).join(', ')})`;
  }
  const list = [paint(g.from), ...stopsOf(g).slice(1, -1).map((s) => `${paint(s.color)} ${num(s.at * 100)}%`), paint(g.to)].join(', ');
  return shape === 'round' ? `radial-gradient(circle farthest-corner at ${point}, ${list})` : `linear-gradient(${g.angle}deg, ${list})`;
}

// ── Patterns ─────────────────────────────────────────────────────────────────────────────────────────────────────

const FADE_POINT: Record<Fade, [number, number]> = {
  'top-left': [0, 0], top: [0.5, 0], 'top-right': [1, 0], left: [0, 0.5], middle: [0.5, 0.5], right: [1, 0.5], 'bottom-left': [0, 1], bottom: [0.5, 1], 'bottom-right': [1, 1],
};
/** What stays of a pattern: nothing at the point it fades towards, all of it away from there. */
function fadeMask(fade: Fade): string {
  const [x, y] = FADE_POINT[fade];
  const stops = (from: number, to: number) => `<stop offset='${from}' stop-color='#000'/><stop offset='${to}' stop-color='#fff'/>`;
  const side = x === 0.5 || y === 0.5;
  const paint = fade !== 'middle' && side
    ? `<linearGradient id='f' x1='${x}' y1='${y}' x2='${x === 0.5 ? x : 1 - x}' y2='${y === 0.5 ? y : 1 - y}'>${stops(0.1, 0.75)}</linearGradient>`
    : `<radialGradient id='f' cx='${x}' cy='${y}' r='${fade === 'middle' ? 0.7 : 1.15}'>${fade === 'middle' ? stops(0.25, 0.95) : stops(0.15, 0.85)}</radialGradient>`;
  return `${paint}<mask id='m'><rect width='100%' height='100%' fill='url(#f)'/></mask>`;
}
const turned = (p: PatternLayer) => [`scale(${num(p.scale ?? 1)})`, p.angle ? `rotate(${num(p.angle)})` : ''].filter(Boolean).join(' ');

/** The whole ground in one picture, so that the pattern can fade over all of it. */
export function patternCss(p: PatternLayer, tokens: Tokens, opacity = 1): string {
  const { w, h, tile } = PATTERNS.find((x) => x.slug === p.pattern)!;
  return dataUrl(`<svg xmlns='http://www.w3.org/2000/svg' width='100%' height='100%'><defs><pattern id='p' width='${w}' height='${h}' patternUnits='userSpaceOnUse' patternTransform='${turned(p)}'>${tile.replaceAll("'C'", `'${hexOf(p.color, tokens)}'`)}</pattern>${p.fade ? fadeMask(p.fade) : ''}</defs>`
    + `<rect width='100%' height='100%' fill='url(#p)'${opacity < 1 ? ` opacity='${num(opacity)}'` : ''}${p.fade ? ` mask='url(#m)'` : ''}/></svg>`);
}

export function textureCss(texture: TextureSlug, color: Color, tokens: Tokens): string {
  const t = TEXTURES.find((x) => x.slug === texture)!;
  const rgb = [1, 3, 5].map((i) => num(parseInt(hexOf(color, tokens).slice(i, i + 2), 16) / 255));
  return dataUrl(`<svg xmlns='http://www.w3.org/2000/svg' width='${TEXTURE_TILE}' height='${TEXTURE_TILE}'><filter id='n' x='0' y='0' width='100%' height='100%' color-interpolation-filters='sRGB'><feTurbulence type='fractalNoise' baseFrequency='${t.x} ${t.y}' numOctaves='${t.octaves}' seed='7' stitchTiles='stitch'/>`
    + `<feColorMatrix values='0 0 0 0 ${rgb[0]} 0 0 0 0 ${rgb[1]} 0 0 0 0 ${rgb[2]} ${t.gain} 0 0 0 ${t.cut}'/></filter><rect width='100%' height='100%' filter='url(#n)'/></svg>`);
}

// ── Fillings of parts ────────────────────────────────────────────────────────────────────────────────────────────

/** The filling of a box, over its own colour. */
export function fillingStyle(f: Filling, tokens: Tokens): Record<string, string> {
  if (f.off) return {};
  const image = f.type === 'gradient' ? gradientCss(f, f.opacity) : patternCss(f, tokens, f.opacity);
  return { 'background-image': image, 'background-size': '100% 100%', 'background-position': '0 0', 'background-repeat': 'no-repeat' };
}

const FILLED_SHAPES = new Set(['rect', 'circle', 'ellipse', 'path', 'polygon', 'polyline']);
export const takesFilling = (node: ElementNode): boolean => FILLED_SHAPES.has(node.tag);
const fillId = (id: string) => `fill-${id}`;
export const shapeFilling = (node: ElementNode): Record<string, string> => (node.filling && !node.filling.off && takesFilling(node) ? { fill: `url(#${fillId(node.id)})` } : {});

/** What the shapes of a drawing are filled with, defined once at its end. A shape's own colour lies under its pattern. */
export function fillingDefs(svg: ElementNode): string {
  const out: string[] = [];
  const visit = (node: ElementNode) => {
    const f = node.filling;
    if (f && !f.off && takesFilling(node)) out.push(f.type === 'gradient' ? gradientDef(node.id, f) : patternDef(node, f));
    for (const c of node.children ?? []) if (c.type === undefined || c.type === 'element') visit(c as ElementNode);
  };
  visit(svg);
  return out.length ? `<defs data-vb-fill="">${out.join('')}</defs>` : '';
}

function gradientDef(id: string, g: Gradient): string {
  const stops = stopsOf(g).map((s) => `<stop offset="${num(s.at)}" style="stop-color:${resolveValue(s.color)};stop-opacity:${num(g.opacity ?? 1)}"/>`).join('');
  // SVG has no gradient around a point; from the point outwards comes nearest.
  if (g.shape === 'round' || g.shape === 'circle') return `<radialGradient id="${fillId(id)}" cx="${num(g.at?.x ?? 0.5)}" cy="${num(g.at?.y ?? 0.5)}" r="0.75">${stops}</radialGradient>`;
  const a = (g.angle * Math.PI) / 180;
  const [dx, dy] = [Math.sin(a) / 2, -Math.cos(a) / 2];
  // As in CSS, the ends lie so far out that the corners have the pure colours.
  const k = Math.abs(Math.sin(a)) + Math.abs(Math.cos(a));
  return `<linearGradient id="${fillId(id)}" x1="${num(0.5 - dx * k)}" y1="${num(0.5 - dy * k)}" x2="${num(0.5 + dx * k)}" y2="${num(0.5 + dy * k)}">${stops}</linearGradient>`;
}

function patternDef(node: ElementNode, p: PatternLayer): string {
  const { w, h, tile } = PATTERNS.find((x) => x.slug === p.pattern)!;
  const own = resolveValue(node.style?.fill ?? node.attrs?.fill ?? 'none');
  // Colours by style: an attribute does not know variables.
  const colored = tile.replace(/(fill|stroke)='C'/g, (_m, k: string) => `${k}='C' style='${k}:${resolveValue(p.color)}'`).replaceAll("'C'", "'none'");
  return `<pattern id="${fillId(node.id)}" width="${w}" height="${h}" patternUnits="userSpaceOnUse" patternTransform="${turned(p)}">`
    + `${own === 'none' ? '' : `<rect width="${w}" height="${h}" style="fill:${own}"/>`}<g opacity="${num(p.opacity)}">${colored}</g></pattern>`;
}
