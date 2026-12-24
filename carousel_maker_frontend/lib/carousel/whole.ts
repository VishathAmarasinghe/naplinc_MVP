'use client';

import { alternateOps, apply, backgroundOps, deepEqual, fontOps, lookTrial, paletteOps, recolorOps, type Scope } from '@vb/ops';
import { surprise, type Alternate, type Asset, type BackgroundLayer, type Color, type Design, type FontChoice, type FontPair, type FontRole, type Gradient, type Hex, type Operation, type PaletteColors, type PatternLayer } from '@vb/schema';
import { settleGestures } from './gestures';
import { askReading } from './reading';
import { showTrial, redraw } from './slides';
import { design, edit, pageNow, useCarousel } from './store';
import { stopTyping } from './typing';
import { useUi } from './ui';

/** The look of the whole carousel, or of the open slide: colours, fonts, backgrounds. One click is one undo step. */

export const scopeNow = (): Scope => { const { pageId } = useCarousel.getState(); return useUi.getState().scope === 'one' && pageId ? { pageId } : 'all'; };

type Make = (d: Design, scope: Scope) => Operation[];
const PALETTE: (name: string, colors: PaletteColors) => Make = (name, colors) => (d, scope) => paletteOps(d, name, colors, scope);
const FONTS: (pair: Pick<FontPair, 'heading' | 'body'>) => Make = (pair) => (d, scope) => fontOps(d, pair, scope);
const GROUND: (change: (layers: BackgroundLayer[], pageId: string) => BackgroundLayer[]) => Make = (change) => (d, scope) => backgroundOps(d, (l, p) => change(l, p.id), scope);
export const looks = {
  palette: PALETTE, fonts: FONTS, ground: GROUND,
  gradient: (g: Gradient | null) => GROUND((l) => withGradient(l, g)),
  pattern: (p: PatternLayer | null) => GROUND((l) => withPattern(l, p)),
};

/** `key`: a slider, whose steps are one undo step. */
export function change(make: Make, label: string, key?: string): void {
  stopTyping();
  settleGestures();
  endPreview();
  const d = design();
  if (!d) return;
  const ops = make(d, scopeNow());
  if (ops.length && edit(ops, { label, ...(key ? { key } : {}) })) askReading();
}

// ── Pointing at something shows it on the open slide ─────────────────────────────────────────────────────────────

/** The open design with its fixed codes connected: the slow part of a trial, the same for everything that is pointed at. */
const connected = new WeakMap<Design, Design>();
function ready(d: Design): Design {
  const known = connected.get(d) ?? lookTrial(d, [{ op: 'connect' }]);
  connected.set(d, known);
  return known;
}
let trial = 0;
let shows = false;
export function preview(make: Make): void {
  cancelAnimationFrame(trial);
  trial = requestAnimationFrame(() => {
    const [d, { pageId, editing }] = [design(), useCarousel.getState()];
    if (!d || !pageId || editing) return;
    shows = true;
    const from = make(d, scopeNow()).some((o) => o.op === 'connect') ? ready(d) : d;
    showTrial(pageId, lookTrial(from, make(from, scopeNow())));
  });
}
export function endPreview(): void {
  cancelAnimationFrame(trial);
  const { pageId } = useCarousel.getState();
  if (shows && pageId) redraw(pageId, true);
  shows = false;
}
export const pointing = (make: Make) => ({ onPointerEnter: () => preview(make), onPointerLeave: endPreview, onFocus: () => preview(make), onBlur: endPreview });

// ── Colours ──────────────────────────────────────────────────────────────────────────────────────────────────────

export const alternate = (kind: Alternate | null): void => change((d) => alternateOps(d, kind), kind ? 'Alternate the slides' : 'All slides in the same colours');
export const recolor = (from: Hex, to: Color): void => change((d) => recolorOps(d, from, to), 'Change colour', 'recolor');

export function setRoleFont(role: FontRole, font: FontChoice): void {
  change((d, scope) => (scope === 'all'
    ? [{ op: 'connect' }, { op: 'setFont', role, font }, ...d.pages.flatMap((p): Operation[] => (p.fonts?.[role] ? [{ op: 'setPage', pageId: p.id, fonts: Object.fromEntries(Object.entries(p.fonts).filter(([k]) => k !== role)) }] : []))]
    : [{ op: 'connect' }, { op: 'setPage', pageId: scope.pageId, fonts: { ...d.pages.find((p) => p.id === scope.pageId)?.fonts, [role]: font } }]), 'Change font');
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
export const withGradient = (layers: BackgroundLayer[], g: Gradient | null): BackgroundLayer[] => put(layers, (l) => l.type === 'gradient', g, layers.findLastIndex((l) => l.type === 'solid') + 1);
export const withPattern = (layers: BackgroundLayer[], p: PatternLayer | null): BackgroundLayer[] => put(layers, isPattern, p, layers.length);

/** The same change of one layer on every slide that has this layer; on the others nothing happens. */
export function changeLayer(index: number, next: (l: BackgroundLayer) => BackgroundLayer, label: string, key?: string): void {
  const page = pageNow();
  const was = page?.background[index];
  if (!page || !was) return;
  change(GROUND((layers, pageId) => { const at = pageId === page.id ? index : layers.findIndex((l) => deepEqual(l, was)); return at < 0 ? layers : layers.map((l, i) => (i === at ? next(l) : l)); }), label, key);
}
export function moveLayer(index: number, by: 1 | -1): void { reorder(index, (l, at) => { const out = [...l]; const [x] = out.splice(at, 1); out.splice(Math.min(out.length, Math.max(0, at + by)), 0, x!); return out; }, 'Move background layer'); }
export function removeLayer(index: number): void { reorder(index, (l, at) => l.filter((_, i) => i !== at), 'Remove background layer'); }
function reorder(index: number, next: (l: BackgroundLayer[], at: number) => BackgroundLayer[], label: string): void {
  const page = pageNow();
  const was = page?.background[index];
  if (!page || !was) return;
  change(GROUND((layers, pageId) => { const at = pageId === page.id ? index : layers.findIndex((l) => deepEqual(l, was)); return at < 0 ? layers : next(layers, at); }), label);
}
export const addLayer = (layer: BackgroundLayer): void => change(GROUND((l) => [...l, layer]), 'Add background layer');
/** The picture with a colour over it, so that the words can still be read. */
export const addPictureBehind = (asset: Asset): void => change(GROUND((l) => [...l.filter((x) => x.type !== 'image' && x.type !== 'overlay'), { type: 'image', asset: asset.id, focus: { x: 0.5, y: 0.5 } }, { type: 'overlay', color: '$bg', opacity: 0.7 }]), 'Picture behind the slide');

// ── Surprise me ──────────────────────────────────────────────────────────────────────────────────────────────────

export function surpriseMe(): void {
  const d = design();
  if (!d) return;
  const s = surprise(Math.random, { palette: d.theme });
  change((now, scope) => {
    const ops: Operation[] = [];
    let at = now;
    // Each step is made on what the one before leaves.
    for (const make of [PALETTE(s.palette.slug, s.palette.colors), FONTS(s.fonts), GROUND((l) => withPattern(withGradient(l, s.gradient), s.pattern ? { type: 'pattern', pattern: s.pattern.slug, color: s.pattern.color, opacity: 0.12, fade: s.pattern.fade } : null))]) {
      const next = make(at, scope);
      ops.push(...next);
      at = apply(at, next, { author: 'user' }).design;
    }
    return ops;
  }, 'Surprise me');
}
