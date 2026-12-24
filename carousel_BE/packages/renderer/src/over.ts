import { CANVAS, pageTokens, walkNodes, type Design, type ElementNode, type Node, type Page } from '@vb/schema';
import type { RenderCtx } from './context.ts';
import { tokensCss } from './css.ts';
import { escapeAttr } from './escape.ts';
import { renderNode } from './nodes/index.ts';
import { pageTextTone, toneVars } from './tone.ts';

/**
 * Parts that go on over the edge. Such a part stands on one slide; the slides beside it draw the same part again in a box
 * that lies as far away as its own slide does. What hangs over there shows here, and the two halves always fit.
 */

const px = (v: string | undefined): number | null => { const m = /^\s*(-?\d+(?:\.\d+)?)px\s*$/.exec(v ?? ''); return m ? Number(m[1]) : null; };

/** From where to where a part can reach on its own slide, or null when only the browser knows. */
function reach(node: Node): [number, number] | null {
  const style = (node as ElementNode).style ?? {};
  const [x, w, h] = node.position ? [node.position.x, node.position.w, node.position.h ?? null] : [px(style.left), px(style.width), px(style.height)];
  if (x === null || w === null) return null;
  const shift = node.move?.x ?? 0;
  if (!node.angle && !style.transform) return [x + shift, x + shift + w];
  if (h === null) return null;
  const [middle, r] = [x + shift + w / 2, Math.hypot(w, h) / 2];
  return [middle - r, middle + r];
}

const hasWords = (node: Node): boolean => [...walkNodes(node)].some((n) => (n as ElementNode).runs?.some((r) => r.text.trim()) || n.type === 'block');

export type FromBeside = { page: Page; by: number; behind: Node[]; front: Node[] };
/** What the other slides send over to this one. `by`: how many slides away they are, below 0 for the ones before it. */
export function partsFromBeside(design: Design, pageId: string): FromBeside[] {
  const here = design.pages.findIndex((p) => p.id === pageId);
  return design.pages.flatMap((page, i): FromBeside[] => {
    const by = i - here;
    if (!by) return [];
    const kids = page.root.children ?? [];
    const seen = (n: Node) => {
      if (!n.over || n.hidden) return false;
      const at = reach(n);
      return at ? at[0] + by * CANVAS.w < CANVAS.w - 0.5 && at[1] + by * CANVAS.w > 0.5 : Math.abs(by) === 1;
    };
    // What lies under the words of its own slide lies under the words here too.
    const words = kids.findIndex(hasWords);
    const [behind, front] = [kids.filter((n, k) => seen(n) && (words < 0 || k < words)), kids.filter((n, k) => seen(n) && words >= 0 && k >= words)];
    return behind.length || front.length ? [{ page, by, behind, front }] : [];
  });
}

export function renderFromBeside(design: Design, list: FromBeside[], side: 'behind' | 'front', ctx: RenderCtx): string {
  return list.filter((b) => b[side].length).map((b) => {
    const tokens = pageTokens(design, b.page);
    // It is one part: both halves have the colours of the slide it stands on.
    const vars = [tokensCss(tokens), toneVars(pageTextTone(b.page, ctx.assets, tokens), ctx.brand)].filter(Boolean).join(';');
    const style = `position:absolute;left:${b.by * CANVAS.w}px;top:0;width:${CANVAS.w}px;height:${CANVAS.h}px;color:var(--ink);${vars}`;
    return `<div data-vb-over="${escapeAttr(b.page.id)}" style="${escapeAttr(style)}">${b[side].map((n) => renderNode(n, { ctx, tokens, isRoot: false })).join('')}</div>`;
  }).join('');
}
