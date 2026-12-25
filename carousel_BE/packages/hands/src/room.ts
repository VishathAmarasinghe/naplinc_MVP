import { CANVAS, contrastRatio } from '@vb/schema';
import { boxOf, isDrawn, touches, type Box } from './geometry.ts';
import { empty, isText } from './pick.ts';

/** Where there is room on a slide: what is really painted counts, not the boxes around it. */

/** A part as large as this is the ground others stand on. */
const GROUND = CANVAS.w * CANVAS.h * 0.55;
const PAD = 10;

/** `at`: whether a box really meets what is painted, for a drawing that fills only a part of its own box. */
export type Leaf = { el: Element; box: Box; at?: (b: Box) => boolean };

/** The lines of a text as they are drawn; its own box may be much wider. */
function lines(el: Element): Box[] {
  const page = el.closest('[data-vb-page]')!.getBoundingClientRect();
  const range = el.ownerDocument.createRange();
  range.selectNodeContents(el);
  return Array.from(range.getClientRects()).filter((r) => r.width > 0 && r.height > 0).map((r) => ({ x: r.left - page.left, y: r.top - page.top, w: r.width, h: r.height }));
}
export function lineCount(el: Element): number {
  const tops: number[] = [];
  for (const b of lines(el)) if (!tops.some((y) => Math.abs(y - (b.y + b.h / 2)) < b.h / 2)) tops.push(b.y + b.h / 2);
  return tops.length;
}
/** The box of what is painted: for a text its words. */
export function inkBox(el: Element): Box {
  const all = isText(el) ? lines(el) : [];
  if (!all.length) return boxOf(el);
  const [x, y] = [Math.min(...all.map((b) => b.x)), Math.min(...all.map((b) => b.y))];
  return { x, y, w: Math.max(...all.map((b) => b.x + b.w)) - x, h: Math.max(...all.map((b) => b.y + b.h)) - y };
}

const grown = (b: Box, by: number): Box => ({ x: b.x - by, y: b.y - by, w: b.w + 2 * by, h: b.h + 2 * by });
const SHAPES = 'path, line, polyline, polygon, rect, circle, ellipse';
/** This much stronger than the slide behind it, a decoration makes words on it hard to read; a faint grid or a soft glow does not. */
const STRONG = 1.7;
const STEP = 9;
const hexOf = (color: string): { hex: string; alpha: number } | null => {
  const m = /^rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?\)$/.exec(color);
  return m && { hex: `#${m.slice(1, 4).map((v) => Math.round(Number(v)).toString(16).padStart(2, '0')).join('')}`, alpha: Number(m[4] ?? 1) };
};
/** The colour behind everything on a slide; null when a picture is there. The layers of a background are the first children of the slide. */
export function groundOf(doc: Document): string | null {
  const page = doc.querySelector('[data-vb-page]');
  if (!page) return null;
  const css = (el: Element) => doc.defaultView!.getComputedStyle(el);
  const root = page.querySelector('[data-vb-id]');
  // A colour gradient goes from one palette colour to another: the colour of the slide is the best guess for it.
  let ground = hexOf(css(page).backgroundColor);
  if (!ground || ground.alpha < 0.5) { const bg = css(page).getPropertyValue('--bg').trim(); ground = /^#[0-9a-f]{6}$/i.test(bg) ? { hex: bg, alpha: 1 } : null; }
  for (const el of [...Array.from(page.children).filter((c) => !c.hasAttribute('data-vb-id')), ...(root ? [root] : [])]) {
    const cs = css(el);
    if (Number(cs.opacity) < 0.5) continue;
    if (el.tagName === 'IMG' || (el !== root && el.querySelector('img')) || /url\("?(?!data:)/.test(cs.backgroundImage)) return null;
    const c = hexOf(cs.backgroundColor);
    if (c && c.alpha > 0.5) ground = c;
  }
  return ground?.hex ?? null;
}
/** Whether words in the colour of this text can be read on the slide itself, not only on the card the text is in. */
export function readsOnGround(el: Element, ground: string | null): boolean {
  const c = hexOf(el.ownerDocument.defaultView!.getComputedStyle(el).color);
  return !ground || !c || contrastRatio(c.hex, ground) >= 4;
}
/** What is strongly painted in the decorations of a slide. */
function decorated(doc: Document): Leaf[] {
  const page = doc.querySelector('[data-vb-page]');
  if (!page) return [];
  const win = doc.defaultView!;
  const css = (el: Element) => win.getComputedStyle(el);
  const root = page.querySelector('[data-vb-id]') ?? page;
  const ground = groundOf(doc) ?? '#ffffff';
  const strong = (color: string, opacity: number): boolean => {
    const c = hexOf(color);
    if (!c || c.alpha * opacity < 0.1) return false;
    const mixed = [1, 3, 5].map((i) => Math.round(parseInt(c.hex.slice(i, i + 2), 16) * c.alpha * opacity + parseInt(ground.slice(i, i + 2), 16) * (1 - c.alpha * opacity)).toString(16).padStart(2, '0'));
    return contrastRatio(`#${mixed.join('')}`, ground) >= STRONG;
  };
  const opacityOf = (el: Element): number => { let o = 1; for (let at: Element | null = el; at && at !== root; at = at.parentElement) o *= Number(css(at).opacity); return o; };
  const origin = page.getBoundingClientRect();
  const drawn = Array.from(doc.querySelectorAll<SVGGeometryElement>(SHAPES)).flatMap((el): Leaf[] => {
    if (!el.closest('[data-role="decoration"]') || el.closest('defs, mask, clipPath, pattern, symbol')) return [];
    const [cs, box] = [css(el), boxOf(el)];
    if (cs.visibility === 'hidden' || cs.display === 'none') return [];
    const o = opacityOf(el);
    const fill = strong(cs.fill, o * Number(cs.fillOpacity));
    const stroke = strong(cs.stroke, o * Number(cs.strokeOpacity));
    const m = el.getScreenCTM()?.inverse();
    if ((!fill && !stroke) || !m) return [];
    // The box of a shape does not count its line, and the road of a map is one thick line.
    const line = stroke ? (parseFloat(cs.strokeWidth) || 0) / 2 / Math.max(0.01, Math.hypot(m.a, m.b)) : 0;
    const at = (b: Box): boolean => {
      const [nx, ny] = [Math.max(1, Math.ceil(b.w / STEP)), Math.max(1, Math.ceil(b.h / STEP))];
      for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) {
        const p = new win.DOMPoint(origin.left + b.x + (b.w * i) / nx, origin.top + b.y + (b.h * j) / ny).matrixTransform(m);
        if ((fill && el.isPointInFill(p)) || (stroke && el.isPointInStroke(p))) return true;
      }
      // A line thinner than the steps between two points.
      const flat = Math.min(box.w, box.h) + 2 * line <= STEP;
      return flat && touches(b, grown(box, line));
    };
    return [{ el, box: grown(box, line), at }];
  });
  const boxes = Array.from(doc.querySelectorAll('[data-role="decoration"], [data-role="decoration"] [data-vb-id]')).flatMap((el): Leaf[] => {
    if (isDrawn(el) || el.tagName.toLowerCase() === 'svg' || css(el).visibility === 'hidden') return [];
    const box = boxOf(el);
    const [cs, o] = [css(el), opacityOf(el)];
    const edge = parseFloat(cs.borderTopWidth) > 0 && strong(cs.borderTopColor, o);
    return box.w * box.h > 0 && box.w * box.h < GROUND && (edge || strong(cs.backgroundColor, o)) ? [{ el, box }] : [];
  });
  return [...drawn, ...boxes];
}

/** Everything a new part should not lie on. */
export function leaves(doc: Document): Leaf[] {
  const win = doc.defaultView!;
  return [...decorated(doc), ...Array.from(doc.querySelectorAll('[data-vb-page] [data-vb-id] [data-vb-id]')).flatMap((el): Leaf[] => {
    if (el.closest('defs') || el.hasAttribute('data-vb-spacer') || win.getComputedStyle(el).visibility === 'hidden') return [];
    if (el.closest('[data-role="decoration"]')) return [];
    if (isText(el)) return lines(el).map((box) => ({ el, box }));
    if (isDrawn(el) ? !!el.querySelector('[data-vb-id]') : empty(el)) return [];
    const plain = boxOf(el);
    // A straight line has no height, but it is there.
    const box = isDrawn(el) && Math.max(plain.w, plain.h) > 0 && Math.min(plain.w, plain.h) < 2 ? grown(plain, 1) : plain;
    const cs = win.getComputedStyle(el);
    // A box that only has lines at its edges, a footer with a rule above it, has room inside.
    if (!isDrawn(el) && el.querySelector('[data-vb-id]') && cs.backgroundImage === 'none' && /^(transparent|rgba\(.*, 0\))$/.test(cs.backgroundColor)) {
      const [t, r, b, l] = [cs.borderTopWidth, cs.borderRightWidth, cs.borderBottomWidth, cs.borderLeftWidth].map((v) => parseFloat(v) || 0) as [number, number, number, number];
      return [t && { ...box, h: t }, b && { ...box, y: box.y + box.h - b, h: b }, l && { ...box, w: l }, r && { ...box, x: box.x + box.w - r, w: r }].flatMap((x) => (x ? [{ el, box: x }] : []));
    }
    return box.w * box.h > 0 && box.w * box.h < GROUND ? [{ el, box }] : [];
  })];
}

/** What a box would lie on. `own`: parts that belong to it. */
export const hits = (box: Box, all: Leaf[], own: Element[] = [], pad = 0): Leaf[] => all.filter((l) => touches(grown(box, pad), l.box) && !own.some((o) => o === l.el || o.contains(l.el) || l.el.contains(o)) && (l.at?.(grown(box, pad)) ?? true));
export const outside = (b: Box, edge = 8): boolean => b.x < edge || b.y < edge || b.x + b.w > CANVAS.w - edge || b.y + b.h > CANVAS.h - edge;

export type Side = 'left' | 'middle' | 'right';
export type Place = { side: Side; box: Box };
/** Ready places from the best to the last, and then every row from the bottom up. */
function places(size: { w: number; h: number }, first: Side, margin: number): Place[] {
  const x: Record<Side, number> = { left: margin, middle: Math.round((CANVAS.w - size.w) / 2), right: Math.round(CANVAS.w - margin - size.w) };
  const sides = [first, ...(['left', 'middle', 'right'] as const).filter((s) => s !== first)];
  const [top, bottom] = [Math.round(Math.max(24, margin * 0.75)), Math.round(CANVAS.h - Math.max(24, margin * 0.75) - size.h)];
  const rows = [bottom, top];
  for (let y = bottom - 24; y > top; y -= 24) rows.push(y);
  return rows.flatMap((y) => sides.map((side): Place => ({ side, box: { x: x[side], y, w: size.w, h: size.h } })));
}
export const sideOf = (b: Box): Side => (Math.abs(b.x + b.w / 2 - CANVAS.w / 2) < 24 ? 'middle' : b.x + b.w / 2 > CANVAS.w / 2 ? 'right' : 'left');

/** A new part for one slide: the part's own element is already drawn there, somewhere. */
export type Wanted = { el: Element; doc: Document; /** Where it would best stand, for example where the other slides have it. */ like?: Box };
/** A place for each of them, the same on all slides if there is one that is free everywhere. `free` false: it lies on something. */
export function findRoom(all: Wanted[], first: Side, margin: number): (Place & { free: boolean })[] {
  const slides = all.map((w) => ({ ...w, box: boxOf(w.el), leaves: leaves(w.doc) }));
  const isFree = (s: (typeof slides)[number], b: Box) => !outside(b) && !hits(b, s.leaves, [s.el], PAD).length;
  const size = { w: Math.max(...slides.map((s) => s.box.w)), h: Math.max(...slides.map((s) => s.box.h)) };
  const fit = (p: Place, s: (typeof slides)[number]): Place => ({ side: p.side, box: { ...s.box, x: p.side === 'left' ? p.box.x : p.side === 'right' ? p.box.x + p.box.w - s.box.w : p.box.x + (p.box.w - s.box.w) / 2, y: p.box.y } });
  const wished = (s: (typeof slides)[number]): Place[] => (s.like ? [fit({ side: sideOf(s.like), box: s.like }, s)] : []);
  const list = places(size, first, margin);
  const everywhere = slides.every((s) => !s.like) ? list.find((p) => slides.every((s) => isFree(s, fit(p, s).box))) : undefined;
  return slides.map((s) => {
    if (everywhere) return { ...fit(everywhere, s), free: true };
    const own = [...wished(s), ...list.map((p) => fit(p, s))];
    const free = own.find((p) => isFree(s, p.box));
    if (free) return { ...free, free: true };
    const covered = (b: Box) => hits(b, s.leaves, [s.el]).reduce((sum, { box: o }) => sum + Math.max(0, Math.min(b.x + b.w, o.x + o.w) - Math.max(b.x, o.x)) * Math.max(0, Math.min(b.y + b.h, o.y + o.h) - Math.max(b.y, o.y)), 0);
    return { ...own.filter((p) => !outside(p.box)).map((p) => ({ p, c: covered(p.box) })).sort((a, b) => a.c - b.c)[0]?.p ?? own[0]!, free: false };
  });
}
