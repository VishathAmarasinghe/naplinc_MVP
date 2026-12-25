import { getAt, scaleNode, setAt } from '@vb/ops';
import { renderNode, type RenderCtx } from '@vb/renderer';
import { walkNodes, type Design, type ElementNode, type Node, type Operation } from '@vb/schema';
import { morph, syncAttributes } from './morph.ts';

/**
 * Changing one part live. The part's own data is changed and drawn by the renderer, on the one element it is, so what is seen
 * while dragging is what is saved. `ops()` gives the difference.
 */

export type NodeKind = 'element' | 'image' | 'icon' | 'block' | 'spacer';
export const kindOf = (n: Node): NodeKind => (('type' in n && n.type) || 'element') as NodeKind;
export const isElementNode = (n: Node): n is ElementNode => kindOf(n) === 'element';

export const round = (n: number, digits = 2) => { const f = 10 ** digits; return Math.round(n * f) / f + 0; };

export function omit<T extends object, K extends keyof T>(o: T, ...keys: K[]): Omit<T, K> {
  const out = { ...o };
  for (const k of keys) delete out[k];
  return out;
}

/** Fields compared one by one; the others are saved whole. `data`: of a block. */
const GROUPS = ['style', 'attrs', 'position', 'frame', 'data'];

export class LivePart {
  draft: Node;
  /** While it is scaled with everything in it: the part before and after that, without what was set since. */
  private scaled: { by: number; from: Node; to: Node; inside: boolean } | null = null;
  constructor(readonly el: Element, readonly node: Node, private readonly ctx: RenderCtx, private readonly tokens: Design['tokens']) {
    this.draft = structuredClone(node);
  }

  /** A part inside this one, by its element. */
  child(el: Element): LivePart {
    const id = el.getAttribute('data-vb-id')!;
    for (const n of walkNodes(this.node)) if (n.id === id) return new LivePart(el, n, this.ctx, this.tokens);
    throw new Error(`no part ${id} inside ${this.node.id}`);
  }

  get(path: string): unknown { return getAt(this.draft, path.split('.')); }

  set(path: string, value: unknown): this {
    setAt(this.draft as unknown as Record<string, unknown>, path.split('.'), value);
    return this;
  }

  /**
   * Makes the part, as it was at the first call, `by` times as large with everything in it. Where it stands has to be set
   * again afterwards. `inside`: it is in a part that is scaled by the same amount, whose operation says it all.
   */
  scaleBy(by: number, inside = false): this {
    const from = this.scaled?.from ?? this.draft;
    const to = scaleNode(from, by);
    this.scaled = { by, from, to, inside };
    this.draft = structuredClone(to);
    return this;
  }

  /** Draws the draft on the element. Children stay untouched, unless they are scaled with it. */
  show(): this {
    const whole = !isElementNode(this.draft) || !!this.scaled;
    const bare = whole ? this.draft : { ...this.draft, runs: undefined, children: undefined } as Node;
    const html = renderNode(bare, { ctx: this.ctx, tokens: this.tokens, isRoot: false });
    const svg = (this.el as SVGElement).ownerSVGElement;
    const box = this.el.ownerDocument.createElement('template');
    box.innerHTML = svg ? `<svg>${html}</svg>` : html;
    const next = svg ? box.content.firstElementChild!.firstElementChild! : box.content.firstElementChild!;
    if (whole) morph(this.el, next); else syncAttributes(this.el, next);
    return this;
  }

  ops(): Operation[] {
    const { scaled } = this;
    if (!scaled) return this.changes(this.node, this.draft);
    if (scaled.inside) return this.changes(scaled.to, this.draft);
    if (scaled.by === 1) return this.changes(this.node, this.draft);
    return [...this.changes(this.node, scaled.from), { op: 'scale', id: this.node.id, by: scaled.by }, ...this.changes(scaled.to, this.draft)];
  }

  private changes(before: Node, after: Node): Operation[] {
    const flat = (n: Node): Map<string, unknown> => {
      const out = new Map<string, unknown>();
      for (const [k, v] of Object.entries(n)) {
        if (k === 'children' || k === 'runs' || k === 'locked') continue;
        if (GROUPS.includes(k) && v && typeof v === 'object') for (const [f, x] of Object.entries(v)) { if (`${k}.${f}` !== 'position.home') out.set(`${k}.${f}`, x); } else out.set(k, v);
      }
      return out;
    };
    const [was, now] = [flat(before), flat(after)];
    const ops: Operation[] = [];
    for (const [path, value] of now) if (value !== undefined && JSON.stringify(was.get(path)) !== JSON.stringify(value)) ops.push({ op: 'set', id: this.node.id, path, value });
    for (const [path, value] of was) if (value !== undefined && now.get(path) === undefined) ops.push({ op: 'set', id: this.node.id, path, value: undefined });
    return ops;
  }
}
