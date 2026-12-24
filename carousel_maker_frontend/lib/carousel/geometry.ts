/** Where parts are, in slide pixels (1080 × 1350). A slide's own document is not scaled, so its client pixels are slide pixels. */

export type Point = { x: number; y: number };
export type Box = { x: number; y: number; w: number; h: number };
/** A box that may be turned: its middle, its own width and height, and its angle in degrees. */
export type Frame = { cx: number; cy: number; w: number; h: number; angle: number };

export const pageOf = (el: Element): HTMLElement => el.closest<HTMLElement>('[data-vb-page]')!;
export const isDrawn = (el: Element): el is SVGGraphicsElement => !!(el as SVGElement).ownerSVGElement;

export function boxOf(el: Element): Box {
  const r = el.getBoundingClientRect();
  const p = pageOf(el).getBoundingClientRect();
  return { x: r.left - p.left, y: r.top - p.top, w: r.width, h: r.height };
}

type Linear = { a: number; b: number; c: number; d: number };
const times = (m: Linear, n: Linear): Linear => ({ a: m.a * n.a + m.c * n.b, b: m.b * n.a + m.d * n.b, c: m.a * n.c + m.c * n.d, d: m.b * n.c + m.d * n.d });

/** Turning and scaling of an element with everything around it, without the shift. */
export function linearOf(el: Element): Linear {
  const page = pageOf(el);
  let m: Linear = { a: 1, b: 0, c: 0, d: 1 };
  let at: Element | null = el;
  if (isDrawn(el)) {
    // Inside a drawing: from the shape to the drawing's own box, then on through the boxes around it.
    const svg = outerSvg(el);
    const inner = el.getCTM();
    if (inner) m = { a: inner.a, b: inner.b, c: inner.c, d: inner.d };
    at = svg;
  }
  const win = el.ownerDocument.defaultView!;
  for (; at && at !== page; at = at.parentElement) {
    const t = win.getComputedStyle(at).transform;
    if (t && t !== 'none') m = times(new win.DOMMatrix(t), m);
  }
  return m;
}

export function outerSvg(el: Element): SVGSVGElement {
  let svg = (el as SVGElement).ownerSVGElement ?? (el as SVGSVGElement);
  while (svg.ownerSVGElement) svg = svg.ownerSVGElement;
  return svg;
}

export function frameOf(el: Element): Frame {
  const b = boxOf(el);
  const middle = { cx: b.x + b.w / 2, cy: b.y + b.h / 2 };
  const m = linearOf(el);
  const angle = (Math.atan2(m.b, m.a) * 180) / Math.PI;
  if (Math.abs(angle) < 0.01) return { ...middle, w: b.w, h: b.h, angle: 0 };
  // The middle of a turned box is the middle of the box around it; its own size comes from before the turn.
  let w: number, h: number;
  if (isDrawn(el)) {
    const own = el.getBBox();
    [w, h] = [own.width, own.height];
  } else {
    const cs = el.ownerDocument.defaultView!.getComputedStyle(el);
    [w, h] = [parseFloat(cs.width) || (el as HTMLElement).offsetWidth, parseFloat(cs.height) || (el as HTMLElement).offsetHeight];
  }
  return { ...middle, w: w * Math.hypot(m.a, m.b), h: h * Math.hypot(m.c, m.d), angle };
}

const rad = (deg: number) => (deg * Math.PI) / 180;
export function turn(p: Point, deg: number): Point {
  const [c, s] = [Math.cos(rad(deg)), Math.sin(rad(deg))];
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c };
}

/** A point of a frame: (-1,-1) is its top left corner, (0,0) its middle, (1,1) its bottom right corner. */
export function pointOf(f: Frame, at: Point): Point {
  const d = turn({ x: (at.x * f.w) / 2, y: (at.y * f.h) / 2 }, f.angle);
  return { x: f.cx + d.x, y: f.cy + d.y };
}

export function contains(f: Frame, p: Point, slack = 0): boolean {
  const d = turn({ x: p.x - f.cx, y: p.y - f.cy }, -f.angle);
  return Math.abs(d.x) <= f.w / 2 + slack && Math.abs(d.y) <= f.h / 2 + slack;
}

/** The upright box around a frame. */
export function around(f: Frame): Box {
  const ps = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => pointOf(f, { x: x!, y: y! }));
  const [x0, y0] = [Math.min(...ps.map((p) => p.x)), Math.min(...ps.map((p) => p.y))];
  return { x: x0, y: y0, w: Math.max(...ps.map((p) => p.x)) - x0, h: Math.max(...ps.map((p) => p.y)) - y0 };
}

export function unionOf(boxes: Box[]): Box {
  const [x, y] = [Math.min(...boxes.map((b) => b.x)), Math.min(...boxes.map((b) => b.y))];
  return { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y };
}
export const touches = (a: Box, b: Box): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
