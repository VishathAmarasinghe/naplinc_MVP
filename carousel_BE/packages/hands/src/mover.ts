import type { Operation } from '@vb/schema';
import { boxOf, isDrawn, type Point } from './geometry.ts';
import { isElementNode, LivePart, round } from './part.ts';

/**
 * Moves one part anywhere on its slide without shifting anything else, whatever way it was placed:
 * - placed by `left/top` (or held from the right or bottom): new `left/top`;
 * - a free part: its slide coordinates;
 * - words in a line: `left/top` counted from their own place, which leaves the rest of the line alone;
 * - in a row, a stack or a drawing: `move`, a shift from its own place.
 *
 * How far the part goes for one unit of these values depends on what is around it (a turned box, the scale of a drawing).
 * That is not worked out but measured: two trial shifts give the exact answer for every nesting.
 */

type Way = 'place' | 'free' | 'line' | 'shift';
const TRIAL = 256;

const middle = (el: Element): Point => { const b = boxOf(el); return { x: b.x + b.w / 2, y: b.y + b.h / 2 }; };

export class Mover {
  readonly way: Way;
  private at: Point;
  /** Slide pixels per unit of the saved value: x' = a·x + c·y, y' = b·x + d·y. */
  private readonly m: { a: number; b: number; c: number; d: number };
  private readonly origin: Point;
  /** Sizes written down only so that the part keeps its size while it moves; dropped again when it does so by itself. */
  private readonly pins: string[] = [];
  /** Parts inside that were placed against something further out, and would jump when this part starts to move. */
  private readonly held: { mover: Mover; from: Point }[] = [];

  constructor(readonly part: LivePart) {
    const { el, node } = part;
    const win = el.ownerDocument.defaultView!;
    const cs = win.getComputedStyle(el);
    const own = isElementNode(node) ? node.style ?? {} : {};
    const placed = ['left', 'top', 'right', 'bottom'].some((k) => own[k] !== undefined);
    this.origin = middle(el);
    const size = boxOf(el);

    if (!isDrawn(el) && isElementNode(node) && cs.position === 'absolute' && (placed || !node.position)) {
      this.way = 'place';
      this.at = { x: parseFloat(cs.left) || 0, y: parseFloat(cs.top) || 0 };
      const [w, h] = [cs.width, cs.height];
      for (const k of ['right', 'bottom']) if (own[k] !== undefined) part.set(`style.${k}`, undefined);
      // Without a width of its own a text is squeezed when it comes near the right edge.
      if (own.width === undefined && w.endsWith('px')) this.pin('width', `${Math.ceil(parseFloat(w) * 100) / 100}px`);
      if (own.height === undefined && own.top !== undefined && own.bottom !== undefined && h.endsWith('px')) this.pin('height', `${round(parseFloat(h))}px`);
    } else if (node.position) {
      this.way = 'free';
      this.at = { x: node.position.x, y: node.position.y };
    } else if (cs.display === 'inline' && !isDrawn(el) && isElementNode(node)) {
      this.way = 'line'; // `move` does nothing to words in a line
      this.at = { x: cs.position === 'relative' ? parseFloat(cs.left) || 0 : 0, y: cs.position === 'relative' ? parseFloat(cs.top) || 0 : 0 };
      part.set('style.position', 'relative').set('style.right', undefined).set('style.bottom', undefined);
    } else {
      this.way = 'shift';
      this.at = { x: node.move?.x ?? 0, y: node.move?.y ?? 0 };
    }

    const inside = (this.way === 'shift' || this.way === 'line') && !isDrawn(el) && cs.position === 'static' && cs.transform === 'none'
      ? Array.from(el.querySelectorAll<HTMLElement>('[data-vb-id]')).filter((c) => !isDrawn(c) && win.getComputedStyle(c).position === 'absolute' && !el.contains(c.offsetParent))
      : [];
    const before = inside.map(middle);

    const p0 = this.trial(0, 0);
    const px = this.trial(TRIAL, 0);
    const py = this.trial(0, TRIAL);
    this.m = { a: (px.x - p0.x) / TRIAL, b: (px.y - p0.y) / TRIAL, c: (py.x - p0.x) / TRIAL, d: (py.y - p0.y) / TRIAL };
    this.write();
    this.held = inside.map((c, i) => ({ from: before[i]!, mover: new Mover(part.child(c)) }));
    // Changing how it is held may have moved it (a margin of `auto`, a text that became a box): back to where it was.
    this.fix(this.origin);
    const now = boxOf(el);
    if (this.way === 'place' && Math.abs(now.w - size.w) > 0.5 && !this.pins.includes('width')) { this.pin('width', cs.width); this.fix(this.origin); }
  }

  private pin(key: 'width' | 'height', value: string): void {
    this.pins.push(key);
    this.part.set(`style.${key}`, value);
  }

  private trial(dx: number, dy: number): Point {
    const at = this.at;
    this.at = { x: at.x + dx, y: at.y + dy };
    this.write();
    this.at = at;
    return middle(this.part.el);
  }

  private write(): void {
    const [x, y] = [round(this.at.x), round(this.at.y)];
    if (this.way === 'place' || this.way === 'line') this.part.set('style.left', `${x}px`).set('style.top', `${y}px`);
    else if (this.way === 'free') this.part.set('position.x', x).set('position.y', y);
    else this.part.set('move', x || y || this.part.node.move ? { x, y } : undefined);
    this.part.show();
  }

  /** Shifts by slide pixels from where it is now. */
  shift(dx: number, dy: number): void {
    const { a, b, c, d } = this.m;
    const det = a * d - b * c;
    if (Math.abs(det) < 1e-9) return; // drawn at size zero: nothing to see, nothing to move
    this.at = { x: this.at.x + (d * dx - c * dy) / det, y: this.at.y + (a * dy - b * dx) / det };
    this.write();
  }

  /** Brings the middle of the part to a point of the slide. */
  private fix(to: Point): void {
    for (let i = 0; i < 2; i++) {
      const now = middle(this.part.el);
      if (Math.hypot(to.x - now.x, to.y - now.y) < 0.02) break;
      this.shift(to.x - now.x, to.y - now.y);
    }
  }

  /** The place `dx, dy` slide pixels from where the drag began. */
  to(dx: number, dy: number): void {
    this.fix({ x: this.origin.x + dx, y: this.origin.y + dy });
    for (const h of this.held) h.mover.fix({ x: h.from.x + dx, y: h.from.y + dy });
  }

  /** After the part was scaled: what is held against something further out follows. `at`: where a point of the slide goes. */
  scaleHeld(by: number, at: (p: Point) => Point): void {
    for (const h of this.held) {
      h.mover.part.scaleBy(by, true).show();
      h.mover.scaleHeld(by, at);
      h.mover.fix(at(h.from));
    }
  }

  /** Brings the middle of the part to a point of the slide, whatever happened to its size. */
  centre(to: Point): void { this.fix(to); }

  ops(): Operation[] {
    const { part } = this;
    for (const key of [...this.pins]) {
      const pinned = part.get(`style.${key}`);
      const before = boxOf(part.el);
      part.set(`style.${key}`, undefined).show();
      const free = boxOf(part.el);
      if (Math.abs(before.w - free.w) > 0.05 || Math.abs(before.h - free.h) > 0.05) part.set(`style.${key}`, pinned).show();
    }
    return [...part.ops(), ...this.held.flatMap((h) => h.mover.ops())];
  }
}
