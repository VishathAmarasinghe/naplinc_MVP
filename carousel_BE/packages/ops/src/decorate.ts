import { CANVAS, GRADIENTS, type BackgroundLayer, type Color, type Decoration, type ElementNode, type Filling, type Gradient, type GroundChoice, type Node, type Operation, type PatternLayer } from '@vb/schema';
import { isElement } from './tree.ts';

/** Decorations and the layers behind a slide: what follows from the design alone, the same for the canvas and the agents. */

type Box = { x: number; y: number; w: number; h: number };

/** One path, so that it takes one colour, gradient or pattern. */
export function decorationNode(d: Decoration, id: string, box: Box): ElementNode {
  return {
    id, tag: 'svg', name: d.name, role: 'decoration', attrs: { viewBox: `0 0 ${d.w} ${d.h}` },
    style: { position: 'absolute', left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, height: `${box.h}px`, overflow: 'visible' },
    children: [{ id: `${id}n1`, tag: 'path', attrs: { d: d.d, ...(d.line ? { fill: 'none', stroke: '$accent', 'stroke-width': String(d.line), 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } : { fill: '$accent' }) } }],
  };
}

/** -1, 0, 1 for left, middle, right and top, middle, bottom. `next`: half on this slide and half on the next one. */
export type Spot = { x: -1 | 0 | 1; y: -1 | 0 | 1; next?: boolean };
/** So much of a part in a corner lies outside. */
const OUTSIDE = 0.3;
export function spotBox({ w, h }: { w: number; h: number }, s: Spot): Box {
  const along = (at: number, size: number, all: number) => Math.round(at === 0 ? (all - size) / 2 : at < 0 ? -size * OUTSIDE : all - size * (1 - OUTSIDE));
  // As wide as the slide: it lies at the edge, not over it.
  const wide = w >= CANVAS.w;
  return { x: s.next ? Math.round(CANVAS.w - w / 2) : wide ? (CANVAS.w - w) / 2 : along(s.x, w, CANVAS.w), y: wide && s.y ? (s.y < 0 ? 0 : CANVAS.h - h) : along(s.y, h, CANVAS.h), w, h };
}

const widthOf = (n: ElementNode) => Number(n.attrs?.viewBox?.trim().split(/[\s,]+/)[2]) || 0;
export const canMirrorNode = (n: Node | null | undefined): n is ElementNode => !!n && isElement(n) && n.tag === 'svg' && widthOf(n) > 0;
/** A drawing mirrored from left to right, or back again. */
export function mirrorOps(n: ElementNode): Operation[] {
  const flip = `translate(${widthOf(n)} 0) scale(-1 1)`;
  return (n.children ?? []).flatMap((c): Operation[] => {
    if (!isElement(c) || c.tag === 'defs') return [];
    const now = c.attrs?.transform ?? '';
    const next = now.startsWith(flip) ? now.slice(flip.length).trim() : `${flip} ${now}`.trim();
    return [{ op: 'set', id: c.id, path: 'attrs.transform', value: next || undefined }];
  });
}

// ── Layers behind the slides ─────────────────────────────────────────────────────────────────────────────────────

const isPattern = (l: BackgroundLayer) => l.type === 'pattern' || l.type === 'dots';
function put(layers: BackgroundLayer[], is: (l: BackgroundLayer) => boolean, next: BackgroundLayer | null, place: number): BackgroundLayer[] {
  const at = layers.findIndex(is);
  const rest = layers.filter((l) => !is(l));
  if (!next) return rest;
  rest.splice(at >= 0 ? Math.min(at, rest.length) : place, 0, next);
  return rest;
}
/** A gradient lies on the colour and under everything else. */
export const withGradient = (layers: BackgroundLayer[], g: Gradient | null): BackgroundLayer[] => put(layers, (l) => l.type === 'gradient', g, layers.map((l) => l.type).lastIndexOf('solid') + 1);
export const withPattern = (layers: BackgroundLayer[], p: PatternLayer | null): BackgroundLayer[] => put(layers, isPattern, p, layers.length);

type Texture = Extract<BackgroundLayer, { type: 'texture' }>;
/** A pattern as it begins, or another one with the colour and strength of the one that is there. */
export const readyPattern = (slug: PatternLayer['pattern'], now?: PatternLayer | null): PatternLayer => ({ ...(now ?? { type: 'pattern', color: '$ink', opacity: 0.15 }), pattern: slug });
/** A pattern in a box or a shape: on a colour, so it is drawn in that of the slide. One that is there keeps how it looks. */
export const patternInside = (slug: PatternLayer['pattern'], now?: Filling | null): PatternLayer => readyPattern(slug, now?.type === 'pattern' ? now : { type: 'pattern', pattern: slug, color: '$bg', opacity: 0.5 });
export const readyTexture = (slug: Texture['texture'], now?: Texture | null): Texture => ({ ...(now ?? { type: 'texture', color: '$ink', opacity: 0.12 }), texture: slug });
export const withTexture = (layers: BackgroundLayer[], t: Texture | null): BackgroundLayer[] => [...layers.filter((l) => l.type !== 'texture'), ...(t ? [t] : [])];
/** The colour under everything. */
export const withColor = (layers: BackgroundLayer[], color: Color): BackgroundLayer[] => (layers.some((l) => l.type === 'solid') ? layers.map((l) => (l.type === 'solid' ? { ...l, color } : l)) : [{ type: 'solid', color }, ...layers]);
/** A picture with a colour over it, so that the words can still be read. */
export const withPicture = (layers: BackgroundLayer[], asset: string | null, over: { color?: Color; opacity?: number; focus?: { x: number; y: number } } = {}): BackgroundLayer[] => [
  ...layers.filter((l) => l.type !== 'image' && l.type !== 'overlay'),
  ...(asset ? [{ type: 'image' as const, asset, focus: over.focus ?? { x: 0.5, y: 0.5 } }, { type: 'overlay' as const, color: over.color ?? '$bg' as Color, opacity: over.opacity ?? 0.7 }] : []),
];
/** Everything of this kind over the other layers. A picture takes the colour over it along. */
export function onTop(layers: BackgroundLayer[], type: BackgroundLayer['type']): BackgroundLayer[] {
  const up = (l: BackgroundLayer) => (type === 'pattern' ? isPattern(l) : l.type === type || (type === 'image' && l.type === 'overlay'));
  return [...layers.filter((l) => !up(l)), ...layers.filter(up)];
}

/** The background a user picked before the carousel is made, as the panels would make it. */
export function groundOf({ kind, name }: GroundChoice): BackgroundLayer[] {
  const base: BackgroundLayer[] = [{ type: 'solid', color: '$bg' }];
  switch (kind) {
    case 'plain': return base;
    case 'gradient': return withGradient(base, GRADIENTS.find((g) => g.slug === name)?.layer ?? null);
    case 'pattern': return withPattern(base, readyPattern(name as PatternLayer['pattern']));
    case 'texture': return withTexture(base, readyTexture(name as Texture['texture']));
  }
}
