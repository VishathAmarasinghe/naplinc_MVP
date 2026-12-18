import { MIN_BODY_PX, type BrandKit, type Design, type MeasuredNode, type Node, type Operation, type PageMeasurement } from '@vb/schema';
import { checkOverflow } from './layout.ts';

export type AutoFitArgs = {
  design: Design;
  pageId: string;
  brand: BrandKit;
  measure: (d: Design) => Promise<PageMeasurement>;
  maxSteps?: number;
};

function findIn(node: Node, id: string): Node | null {
  if (node.id === id) return node;
  for (const c of ('children' in node && node.children) || []) {
    const hit = findIn(c, id);
    if (hit) return hit;
  }
  return null;
}

/** Text that can still shrink: the overflowing part itself if it is text, else the text inside it; the rest of the page once those are at 22px. */
function candidates(m: PageMeasurement, overflowing: MeasuredNode[], canShrink: (n: MeasuredNode) => boolean): MeasuredNode[] {
  const texts = m.nodes.filter((n) => n.kind === 'text' && !n.decoration && canShrink(n));
  const byId = new Map(m.nodes.map((n) => [n.id, n]));
  const inside = (n: MeasuredNode, anc: string) => {
    for (let p = n.parentId; p; p = byId.get(p)?.parentId) if (p === anc) return true;
    return false;
  };
  const picked = texts.filter((t) => overflowing.some((o) => o.id === t.id || inside(t, o.id)));
  return picked.length ? picked : texts;
}

/**
 * Shrinks text until nothing overflows: the longest overflowing text first, one type-scale step and then 2px at a time,
 * never below 22px, re-measuring after each step. One `set style.font-size` per changed part.
 */
export async function autoFit({ design, pageId, brand, measure, maxSteps = 20 }: AutoFitArgs): Promise<{ ops: Operation[]; result: 'fixed' | 'split-needed' | 'not-overflow' }> {
  const d = structuredClone(design);
  const root = d.pages.find((p) => p.id === pageId)?.root;
  const scale = Object.values(brand.typeScale).sort((a, b) => b - a);
  const changed = new Map<string, number>();
  const ops = () => [...changed].map(([id, size]): Operation => ({ op: 'set', id, path: 'style.font-size', value: `${size}px` }));

  let m = await measure(d);
  if (!root || checkOverflow(m).length === 0) return { ops: [], result: 'not-overflow' };

  for (let step = 0; step < maxSteps; step++) {
    const overflow = checkOverflow(m);
    if (overflow.length === 0) return { ops: ops(), result: 'fixed' };
    const hit = new Set(overflow.map((i) => i.nodeId));
    const shrinkable = candidates(m, m.nodes.filter((n) => hit.has(n.id)), (n) => (n.fontSizePx ?? 0) > MIN_BODY_PX && !!findIn(root, n.id))
      .sort((a, b) => (b.textLength ?? 0) - (a.textLength ?? 0));
    const target = shrinkable[0];
    if (!target) return { ops: ops(), result: 'split-needed' };

    const node = findIn(root, target.id)! as Node & { style?: Record<string, string | number> };
    const own = parseFloat(String(node.style?.['font-size'] ?? ''));
    const current = Number.isFinite(own) ? own : target.fontSizePx!;
    const lower = scale.find((s) => s < current);
    const next = Math.max(MIN_BODY_PX, changed.has(target.id) || lower === undefined ? current - 2 : lower);
    node.style = { ...(node.style ?? {}), 'font-size': `${next}px` };
    changed.set(target.id, next);
    m = await measure(d);
  }
  return { ops: ops(), result: checkOverflow(m).length === 0 ? 'fixed' : 'split-needed' };
}
