import type { ElementNode, IconNode, ImageNode, Node, Operation } from '@vb/schema';
import { frameOf, isDrawn, pointOf, turn, type Frame, type Point } from './geometry';
import { Mover } from './mover';
import { isElementNode, kindOf, round, type LivePart } from './part';

/** Stretching one part, as in Canva: what each handle does depends on what the part is (plan 5.3). */

/** Which side of the box a handle is on: -1, 0 or 1 in each direction. */
export type Handle = { x: -1 | 0 | 1; y: -1 | 0 | 1 };
export type PartType = 'text' | 'shape' | 'group' | 'picture' | 'icon' | 'drawing' | 'drawn' | 'block';
export type Handles = { sides: ('x' | 'y')[]; corners: 'free' | 'ratio' | null };

const MIN = 8;
const FREE_SHAPES = ['rect', 'ellipse'];

export function typeOf(node: Node, el: Element): PartType {
  const kind = kindOf(node);
  if (kind === 'image') return 'picture';
  if (kind === 'icon') return 'icon';
  if (kind !== 'element') return 'block';
  if (isDrawn(el)) return 'drawn';
  const n = node as ElementNode;
  if (n.tag === 'svg') return 'drawing';
  if (n.runs) return 'text';
  return n.children?.length ? 'group' : 'shape';
}

export function handlesFor(node: Node, el: Element): Handles {
  const type = typeOf(node, el);
  switch (type) {
    case 'text': return { sides: ['x'], corners: 'ratio' };
    case 'shape': return { sides: ['x', 'y'], corners: 'free' };
    case 'picture': return { sides: ['x', 'y'], corners: 'ratio' };
    case 'icon': return { sides: [], corners: 'ratio' };
    case 'drawing': return { sides: [], corners: (node as ElementNode).attrs?.viewBox ? 'ratio' : null };
    // What is inside keeps its size; scaling a group with everything in it comes with its own operation (phase 2).
    case 'group': return { sides: painted(el) ? ['x', 'y'] : ['x'], corners: null };
    case 'block': return { sides: [], corners: null };
    case 'drawn': {
      const n = node as ElementNode;
      if (n.style?.transform) return { sides: [], corners: null };
      return FREE_SHAPES.includes(n.tag) && !n.attrs?.transform ? { sides: ['x', 'y'], corners: 'free' } : { sides: [], corners: 'ratio' };
    }
  }
}

function painted(el: Element): boolean {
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
    this.minWidth = this.type === 'text' && handle.y === 0 ? this.longestWord() : MIN;
    if (['text', 'shape', 'group'].includes(this.type)) {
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

  /** A text box is never narrower than its longest word, so no word is cut in two. */
  private longestWord(): number {
    const el = this.el as HTMLElement;
    const was = el.getAttribute('style');
    el.style.minWidth = '0'; el.style.maxWidth = 'none'; el.style.whiteSpace = 'normal'; el.style.width = 'min-content';
    const w = parseFloat(el.ownerDocument.defaultView!.getComputedStyle(el).width);
    if (was === null) el.removeAttribute('style'); else el.setAttribute('style', was);
    return Math.max(MIN, Math.ceil(w * 100) / 100) * (this.start.w / this.css.w);
  }

  /** The pointer moved by `d` slide pixels since the handle was taken; `ratio`: keep the shape of the box (Shift). */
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

  /** Gives the part this size in slide pixels; the opposite edge or corner stays where it is. */
  size(w: number, h: number): void {
    const { start: f, handle: hd } = this;
    this.apply(w / (f.w || 1), h / (f.h || 1));
    this.part.show();
    const anchor = { x: -hd.x, y: hd.y === 0 && (this.type === 'text' || this.type === 'group') ? -1 : -hd.y };
    const want = pointOf(f, anchor);
    for (let i = 0; i < 2; i++) {
      const now = pointOf(frameOf(this.el), anchor);
      if (Math.hypot(want.x - now.x, want.y - now.y) < 0.02) break;
      this.mover.shift(want.x - now.x, want.y - now.y);
    }
  }

  private apply(kx: number, ky: number): void {
    const { part, css } = this;
    const corner = this.handle.x !== 0 && this.handle.y !== 0;
    switch (this.type) {
      case 'text': return corner ? this.scaleText(kx) : void part.set('style.width', `${round(css.w * kx)}px`);
      case 'shape': case 'group':
        if (this.handle.x) part.set('style.width', `${round(css.w * kx)}px`);
        if (this.handle.y) part.set('style.height', `${round(css.h * ky)}px`);
        return;
      case 'drawing':
        part.set('style.width', `${round(css.w * kx)}px`).set('style.height', `${round(css.h * kx)}px`);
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
