import { isLine, scaleProblem } from '@vb/ops';
import { CHART_HEIGHT, type ChartData } from '@vb/blocks';
import type { BlockNode, ElementNode, IconNode, ImageNode, Node, Operation } from '@vb/schema';
import { frameOf, isDrawn, pointOf, turn, type Frame, type Point } from './geometry.ts';
import { Mover } from './mover.ts';
import { isElementNode, kindOf, round, type LivePart } from './part.ts';

/** Stretching one part, as in Canva: what each handle does depends on what the part is (plan 5.3). */

/** Which side of the box a handle is on: -1, 0 or 1 in each direction. */
export type Handle = { x: -1 | 0 | 1; y: -1 | 0 | 1 };
export type PartType = 'text' | 'shape' | 'group' | 'picture' | 'icon' | 'line' | 'drawing' | 'drawn' | 'block';
export type Handles = { sides: ('x' | 'y')[]; corners: 'free' | 'ratio' | null; turn: boolean };

const MIN = 8;
/** Narrower than this the words of an infographic block have no room. */
const BLOCK_MIN = 240;
const FREE_SHAPES = ['rect', 'ellipse'];

export function typeOf(node: Node, el: Element): PartType {
  const kind = kindOf(node);
  if (kind === 'image') return 'picture';
  if (kind === 'icon') return 'icon';
  if (kind !== 'element') return 'block';
  if (isDrawn(el)) return 'drawn';
  const n = node as ElementNode;
  const line: boolean = isLine(n);
  if (line) return 'line';
  if (n.tag === 'svg') return 'drawing';
  if (n.runs) return 'text';
  return n.children?.length ? 'group' : 'shape';
}

export function handlesFor(node: Node, el: Element): Handles {
  // Words in a line cannot be turned on their own.
  const turn = isDrawn(el) || el.ownerDocument.defaultView!.getComputedStyle(el).display !== 'inline';
  return { ...stretching(node, el), turn };
}

function stretching(node: Node, el: Element): Omit<Handles, 'turn'> {
  const type = typeOf(node, el);
  switch (type) {
    case 'text': return { sides: ['x'], corners: 'ratio' };
    case 'shape': return { sides: ['x', 'y'], corners: 'free' };
    case 'picture': return { sides: ['x', 'y'], corners: 'ratio' };
    case 'icon': return { sides: [], corners: 'ratio' };
    // A line gets longer, its ends stay as they are. A shape made to be stretched is; other drawings keep their ratio.
    case 'line': return { sides: ['x'], corners: null };
    case 'drawing': return { sides: (node as ElementNode).attrs?.preserveAspectRatio === 'none' ? ['x', 'y'] : [], corners: 'ratio' };
    // A side lets the panel grow and what is inside keeps its size; a corner scales everything together.
    case 'group': return { sides: painted(el) ? ['x', 'y'] : ['x'], corners: scaleProblem(node) ? null : 'ratio' };
    // The words of a chart keep their size; its drawing gets higher.
    case 'block': return { sides: [...(node.position ? ['x' as const] : []), ...(chartOf(node) ? ['y' as const] : [])], corners: null };
    case 'drawn': {
      const n = node as ElementNode;
      if (n.style?.transform) return { sides: [], corners: null };
      return FREE_SHAPES.includes(n.tag) && !n.attrs?.transform ? { sides: ['x', 'y'], corners: 'free' } : { sides: [], corners: 'ratio' };
    }
  }
}

/** The data of a chart, the only block with a height of its own. */
const chartOf = (node: Node): ChartData | null => ((node as BlockNode).block === 'chart' ? ((node as BlockNode).data as ChartData) : null);

export function painted(el: Element): boolean {
  const cs = el.ownerDocument.defaultView!.getComputedStyle(el);
  return cs.backgroundImage !== 'none' || !/^(transparent|rgba\(.*, 0\))$/.test(cs.backgroundColor) || parseFloat(cs.borderTopWidth) > 0;
}

const px = (v: string | undefined): number | null => (v && /^-?[\d.]+px$/.test(v.trim()) ? parseFloat(v) : null);

function lineCount(el: Element): number {
  const range = el.ownerDocument.createRange();
  range.selectNodeContents(el);
  const tops: number[] = [];
  for (const r of Array.from(range.getClientRects())) if (r.width > 0 && !tops.some((t) => Math.abs(t - r.bottom) < r.height / 2)) tops.push(r.bottom);
  return tops.length;
}

export class Sizer {
  readonly start: Frame;
  private readonly mover: Mover;
  private readonly type: PartType;
  private readonly node: Node;
  private readonly el: Element;
  /** The part's own css size, before any turn or scale around it. */
  private readonly css: { w: number; h: number };
  private readonly minWidth: number;
  private readonly lines: number;

  constructor(private readonly part: LivePart, readonly handle: Handle, private readonly keepRatio: boolean) {
    this.el = part.el;
    this.node = part.node;
    this.type = typeOf(this.node, this.el);
    this.start = frameOf(this.el);
    this.mover = new Mover(part);
    const cs = this.el.ownerDocument.defaultView!.getComputedStyle(this.el);
    this.css = { w: parseFloat(cs.width) || this.start.w, h: parseFloat(cs.height) || this.start.h };
    this.lines = this.type === 'text' ? lineCount(this.el) : 0;
    this.minWidth = this.type === 'text' && handle.y === 0 ? this.longestWord() : this.type === 'block' ? BLOCK_MIN : MIN;
    if (this.type === 'group' && handle.x && handle.y) this.prepareScaling();
    else if (['text', 'shape', 'group'].includes(this.type)) {
      const own = (this.node as ElementNode).style ?? {};
      for (const k of ['min-width', 'max-width', ...(this.type === 'text' ? [] : ['min-height', 'max-height'])]) if (own[k]) part.set(`style.${k}`, undefined);
      const parent = this.el.parentElement;
      const row = parent && this.el.ownerDocument.defaultView!.getComputedStyle(parent);
      // A row (or stack) shares out its room along itself; a size set by hand in that direction has to win.
      if (row && /flex/.test(row.display) && (/^column/.test(row.flexDirection) ? handle.y : handle.x) !== 0) part.set('style.flex', 'none');
      part.set('style.width', `${round(this.css.w)}px`);
      if (this.type === 'text' && handle.y === 0) {
        if (/nowrap|pre$/.test(cs.whiteSpace)) part.set('style.white-space', 'normal');
        if (own.height && !painted(this.el)) part.set('style.height', undefined); // the height follows from the words
      }
    }
  }

  /** Before a group is scaled, what it takes over from outside becomes its own: its size, and the text size of its words. */
  private prepareScaling(): void {
    const { part } = this;
    const el = this.el as HTMLElement;
    const win = el.ownerDocument.defaultView!;
    const cs = win.getComputedStyle(el);
    const own = (this.node as ElementNode).style ?? {};
    const inPx = (v: string | undefined) => !!v && /^-?[\d.]+px$/.test(v.trim());
    if (!inPx(own['font-size'])) part.set('style.font-size', cs.fontSize);
    if (own['letter-spacing'] === undefined && cs.letterSpacing !== 'normal') part.set('style.letter-spacing', cs.letterSpacing);
    // A line height without a unit follows the text size; one in px, also of a part around it, does not.
    if (own['line-height'] === undefined && this.lineHeightInPx()) part.set('style.line-height', cs.lineHeight);
    for (const k of ['min-width', 'max-width', 'min-height', 'max-height']) if (own[k] && !inPx(own[k])) part.set(`style.${k}`, undefined);
    part.set('style.width', `${round(this.css.w, 3)}px`).set('style.flex', 'none');
    // Its height is written down only when it does not follow from what is inside.
    const was = el.getAttribute('style');
    el.style.width = cs.width; el.style.height = 'auto'; el.style.alignSelf = 'flex-start'; el.style.flex = 'none'; el.style.bottom = 'auto';
    const free = parseFloat(win.getComputedStyle(el).height);
    if (was === null) el.removeAttribute('style'); else el.setAttribute('style', was);
    if (Math.abs(free - this.css.h) > 0.5) part.set('style.height', `${round(this.css.h, 3)}px`);
  }

  private lineHeightInPx(): boolean {
    // Two text sizes at once tell it: only a line height with a unit stays the same.
    const el = this.el as HTMLElement;
    const win = el.ownerDocument.defaultView!;
    const was = el.getAttribute('style');
    const before = parseFloat(win.getComputedStyle(el).lineHeight);
    el.style.fontSize = `${parseFloat(win.getComputedStyle(el).fontSize) * 2}px`;
    const after = parseFloat(win.getComputedStyle(el).lineHeight);
    if (was === null) el.removeAttribute('style'); else el.setAttribute('style', was);
    return Number.isFinite(before) && Math.abs(after - before) < 0.01;
  }

  /** A text box is never narrower than its longest word, so no word is cut in two. */
  private longestWord(): number {
    const el = this.el as HTMLElement;
    const was = el.getAttribute('style');
    el.style.minWidth = '0'; el.style.maxWidth = 'none'; el.style.whiteSpace = 'normal'; el.style.width = 'min-content';
    const w = parseFloat(el.ownerDocument.defaultView!.getComputedStyle(el).width);
    if (was === null) el.removeAttribute('style'); else el.setAttribute('style', was);
    return Math.max(MIN, Math.ceil(w * 100) / 100) * (this.start.w / this.css.w);
  }

  /** The pointer moved by `d` page pixels since the handle was taken; `ratio`: keep the shape of the box (Shift). */
  to(d: Point, ratio = false): void {
    const { start: f, handle: hd } = this;
    const own = turn(d, -f.angle);
    let w = f.w + hd.x * own.x;
    let h = f.h + hd.y * own.y;
    if (hd.x && hd.y && (this.keepRatio || ratio)) {
      const s = Math.max(MIN / Math.max(f.w, f.h, 1), (w * f.w + h * f.h) / (f.w * f.w + f.h * f.h));
      [w, h] = [f.w * s, f.h * s];
    } else {
      [w, h] = [Math.max(this.minWidth, w), Math.max(MIN, h)];
    }
    this.size(w, h);
  }

  /** Gives the part this size in page pixels; the opposite edge or corner stays where it is. */
  size(w: number, h: number): void {
    const { start: f, handle: hd } = this;
    this.apply(w / (f.w || 1), h / (f.h || 1));
    this.part.show();
    const anchor = { x: -hd.x, y: hd.y === 0 && (this.type === 'text' || this.type === 'group' || this.type === 'block') ? -1 : -hd.y };
    const want = pointOf(f, anchor);
    for (let i = 0; i < 2; i++) {
      const now = pointOf(frameOf(this.el), anchor);
      if (Math.hypot(want.x - now.x, want.y - now.y) < 0.02) break;
      this.mover.shift(want.x - now.x, want.y - now.y);
    }
    this.followInside(w / (f.w || 1));
  }

  /** One of several parts scaled together: `k` times as large, with its middle here. */
  scaleTo(k: number, middle: Point): void {
    this.apply(k, k);
    this.part.show();
    this.mover.centre(middle);
    this.followInside(k);
  }

  private followInside(k: number): void {
    if (this.type !== 'group' || !this.handle.x || !this.handle.y) return;
    const [f, now] = [this.start, frameOf(this.el)];
    this.mover.scaleHeld(k, (p) => ({ x: now.cx + (p.x - f.cx) * k, y: now.cy + (p.y - f.cy) * k }));
  }

  private apply(kx: number, ky: number): void {
    const { part, css } = this;
    const corner = this.handle.x !== 0 && this.handle.y !== 0;
    switch (this.type) {
      case 'text': return corner ? this.scaleText(kx) : void part.set('style.width', `${round(css.w * kx)}px`);
      case 'group': if (corner) { part.scaleBy(round(Math.min(100, Math.max(0.01, kx)), 4)); return; }
      // falls through
      case 'shape':
        if (this.handle.x) part.set('style.width', `${round(css.w * kx)}px`);
        if (this.handle.y) part.set('style.height', `${round(css.h * ky)}px`);
        return;
      case 'block': {
        const { position } = this.node;
        const chart = chartOf(this.node);
        if (position && this.handle.x) part.set('position.w', round(position.w * kx));
        if (chart && this.handle.y) part.set('data.height', Math.round(Math.min(CHART_HEIGHT[1], Math.max(CHART_HEIGHT[0], chart.height + css.h * (ky - 1)))));
        return;
      }
      case 'line': {
        // The drawing gets as many units more as it gets wider, so nothing in it is stretched.
        const box = ((this.node as ElementNode).attrs?.viewBox ?? '').trim().split(/[\s,]+/).map(Number);
        const k = corner ? 1 : kx;
        part.set('attrs.viewBox', [box[0] ?? 0, box[1] ?? 0, round((box[2] || css.w) * k), box[3] || css.h].join(' '));
        part.set('style.width', `${round(css.w * kx)}px`);
        if (corner) part.set('style.height', `${round(css.h * kx)}px`);
        return;
      }
      case 'drawing':
        // Without a frame of its own a drawing would only get more room, not become larger.
        if (!(this.node as ElementNode).attrs?.viewBox) part.set('attrs.viewBox', `0 0 ${round(css.w)} ${round(css.h)}`);
        part.set('style.width', `${round(css.w * kx)}px`).set('style.height', `${round(css.h * ky)}px`);
        return;
      case 'picture': {
        const { frame, position } = this.node as ImageNode;
        part.set('frame.w', round(frame.w * kx)).set('frame.h', round(frame.h * ky));
        if (position) part.set('position.w', round(position.w * kx));
        return;
      }
      case 'icon': { part.set('size', round((this.node as IconNode).size * kx)); return; }
      case 'drawn': return this.scaleDrawn(kx, ky);
    }
  }

  private scaleDrawn(kx: number, ky: number): void {
    const { tag, attrs = {} } = this.node as ElementNode;
    const num = (k: string) => parseFloat(attrs[k] ?? '0');
    const set = (k: string, v: number) => this.part.set(`attrs.${k}`, String(round(v, 3)));
    if (!attrs.transform && tag === 'rect') { set('width', num('width') * kx); set('height', num('height') * ky); return; }
    if (!attrs.transform && tag === 'ellipse') { set('rx', num('rx') * kx); set('ry', num('ry') * ky); return; }
    if (!attrs.transform && tag === 'circle') { set('r', num('r') * kx); return; }
    // A scale in front of the shape's own transform; the mover puts it back on its fixed corner.
    const m = /^scale\(([\d.]+)\)\s*(.*)$/.exec(attrs.transform ?? '');
    this.part.set('attrs.transform', `scale(${round((m ? Number(m[1]) : 1) * kx, 4)}) ${m ? m[2] : attrs.transform ?? ''}`.trim());
  }

  private scaleText(k: number): void {
    const { part, css } = this;
    const own = (this.node as ElementNode).style ?? {};
    const cs = parseFloat(own['font-size'] ?? '') && px(own['font-size']) ? px(own['font-size'])! : this.fontSize;
    const size = Math.max(6, round(cs * k, 1));
    const s = size / cs;
    part.set('style.font-size', `${size}px`);
    for (const key of ['letter-spacing', 'line-height', 'height', 'min-height', 'border-radius', 'padding', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left']) {
      const v = own[key];
      if (v && /px/.test(v)) part.set(`style.${key}`, v.replace(/-?[\d.]+px/g, (n) => `${round(parseFloat(n) * s)}px`));
    }
    // The same words on the same lines: letters do not grow by exactly the same share, so the box may need a hair more.
    for (const extra of [0, 0.5, 1, 2, 4]) {
      part.set('style.width', `${round(css.w * s + extra)}px`).show();
      if (lineCount(this.el) <= this.lines) break;
    }
  }

  private get fontSize(): number {
    this.sizeBefore ??= parseFloat(this.el.ownerDocument.defaultView!.getComputedStyle(this.el).fontSize);
    return this.sizeBefore;
  }
  private sizeBefore: number | undefined;

  ops(): Operation[] {
    // A one-line text keeps a box that grows with its words, when it had one.
    const { part, type } = this;
    if (type === 'text' && this.handle.y !== 0 && isElementNode(this.node) && !this.node.style?.width && this.lines === 1) {
      const before = frameOf(this.el);
      const width = part.get('style.width');
      part.set('style.width', undefined).show();
      const free = frameOf(this.el);
      if (lineCount(this.el) !== 1 || Math.abs(free.cx - before.cx) > 1 || Math.abs(free.w - before.w) > 4) part.set('style.width', width).show();
    }
    return this.mover.ops();
  }
}
