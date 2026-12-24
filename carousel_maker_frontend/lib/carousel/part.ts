import { getAt, setAt } from '@vb/ops';
import { renderNode, type RenderCtx } from '@vb/renderer';
import { walkNodes, type Design, type ElementNode, type Node, type Operation } from '@vb/schema';
import { morph, syncAttributes } from './morph';

/**
 * Changing one part live. The part's own data is changed and drawn by the renderer, on the one element it is, so what is seen
 * while dragging is what is saved. `ops()` gives the difference.
 */

export type NodeKind = 'element' | 'image' | 'icon' | 'block' | 'spacer';
export const kindOf = (n: Node): NodeKind => (('type' in n && n.type) || 'element') as NodeKind;
export const isElementNode = (n: Node): n is ElementNode => kindOf(n) === 'element';

export const round = (n: number, digits = 2) => { const f = 10 ** digits; return Math.round(n * f) / f + 0; };

/** Fields compared one by one; the others are saved whole. */
const GROUPS = ['style', 'attrs', 'position', 'frame'];

export class LivePart {
  draft: Node;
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

  /** Draws the draft on the element. Children stay untouched. */
  show(): this {
    const whole = !isElementNode(this.draft);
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
    const flat = (n: Node): Map<string, unknown> => {
      const out = new Map<string, unknown>();
      for (const [k, v] of Object.entries(n)) {
        if (k === 'children' || k === 'runs' || k === 'locked') continue;
        if (GROUPS.includes(k) && v && typeof v === 'object') for (const [f, x] of Object.entries(v)) { if (`${k}.${f}` !== 'position.home') out.set(`${k}.${f}`, x); } else out.set(k, v);
      }
      return out;
    };
    const [was, now] = [flat(this.node), flat(this.draft)];
    const ops: Operation[] = [];
    for (const [path, value] of now) if (value !== undefined && JSON.stringify(was.get(path)) !== JSON.stringify(value)) ops.push({ op: 'set', id: this.node.id, path, value });
    for (const [path, value] of was) if (value !== undefined && now.get(path) === undefined) ops.push({ op: 'set', id: this.node.id, path, value: undefined });
    return ops;
  }
}
