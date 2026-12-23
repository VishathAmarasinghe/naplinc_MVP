import { checkId, MIN_BODY_PX, type BrandKit, type CheckItem, type Design, type MeasuredNode, type Node, type Operation, type PageMeasurement } from '@vb/schema';
import { checkFooterClear, checkMargins, checkOverflow } from './layout.ts';

export type AutoFitArgs = {
  design: Design;
  pageId: string;
  brand: BrandKit;
  measure: (d: Design) => Promise<PageMeasurement>;
  /** The check id (checkId) of the warning Auto-fit was clicked on; default: the page's first fit problem. */
  target?: string;
  /** How often the page may be measured again. */
  maxSteps?: number;
};

export type AutoFitResult = {
  ops: Operation[];
  /** `fixed`: a fresh check finds no fit problem on the named part. `split-needed`: no size clears it, so nothing is changed. */
  result: 'fixed' | 'split-needed' | 'not-overflow';
};

/**
 * What Auto-fit can fix: overflow and cut-off text, plus laid-out parts pushed below the bottom margin or into the footer
 * zone (too much content for the usable area, which ends at y 1206). Free parts past a margin or the page edge are placed
 * by hand: shrinking text will not move them.
 */
export function fitIssues(m: PageMeasurement): CheckItem[] {
  const laidOut = new Set(m.nodes.filter((n) => !n.free).map((n) => n.id));
  const placedByHand = (i: CheckItem) => !!i.nodeId && !laidOut.has(i.nodeId) && i.message.endsWith(' edge');
  const bottom = checkMargins(m).filter((i) => i.nodeId && laidOut.has(i.nodeId) && i.message.endsWith('bottom margin'));
  const footer = checkFooterClear(m).filter((i) => laidOut.has(i.nodeId));
  return [...checkOverflow(m).filter((i) => !placedByHand(i)), ...bottom, ...footer];
}

/** True when the problem is one Auto-fit can try: overflow, a laid-out part below the bottom margin or in the footer zone. */
export const isFitIssue = (item: CheckItem) => item.check === 'overflow' || item.check === 'footerClear' || (item.check === 'margin' && item.message.endsWith('bottom margin'));

function findIn(node: Node, id: string): Node | null {
  if (node.id === id) return node;
  for (const c of ('children' in node && node.children) || []) {
    const hit = findIn(c, id);
    if (hit) return hit;
  }
  return null;
}

/** The text of one part: the part itself when it is text, else the text inside it. */
function textOf(m: PageMeasurement, partId: string): MeasuredNode[] {
  const byId = new Map(m.nodes.map((n) => [n.id, n]));
  const inside = (n: MeasuredNode) => {
    for (let p: string | undefined = n.id; p; p = byId.get(p)?.parentId) if (p === partId) return true;
    return false;
  };
  return m.nodes.filter((n) => n.kind === 'text' && !n.decoration && inside(n));
}

/**
 * Shrinks text until the named part fits (SYSTEM-CHANGES §10): the named part's own text first, the longest one
 * first, one step of the type scale at a time and never below the minimum, with a fresh check of that part after each
 * step. When its own text cannot clear it (the part is pushed down by what is above it), the sizes go back and the rest
 * of the page's text is tried. Only font sizes change, never the words; nothing is changed unless the problem clears.
 */
export async function autoFit({ design, pageId, brand, measure, target, maxSteps = 24 }: AutoFitArgs): Promise<AutoFitResult> {
  const start = await measure(design);
  const root = design.pages.find((p) => p.id === pageId)?.root;
  const problems = fitIssues(start);
  const named = target ? problems.find((i) => checkId(i) === target) : problems[0];
  if (!root || !named) return { ops: [], result: 'not-overflow' };
  const scale = Object.values(brand.typeScale).filter((s) => s >= MIN_BODY_PX).sort((a, b) => b - a);
  const own = new Set(textOf(start, named.nodeId).map((n) => n.id));
  let steps = 0;

  const shrink = async (may: (n: MeasuredNode) => boolean): Promise<Operation[] | null> => {
    const d = structuredClone(design);
    const page = d.pages.find((p) => p.id === pageId)!.root;
    const changed = new Map<string, number>();
    let m = start;
    const lower = (n: MeasuredNode) => scale.find((s) => s < (changed.get(n.id) ?? n.fontSizePx ?? 0) - 0.5);
    while (steps < maxSteps) {
      const next = m.nodes
        .filter((n) => n.kind === 'text' && !n.decoration && may(n) && lower(n) !== undefined && findIn(page, n.id))
        .sort((a, b) => (b.textLength ?? 0) - (a.textLength ?? 0))[0];
      if (!next) return null;
      const size = lower(next)!;
      const node = findIn(page, next.id)! as Node & { style?: Record<string, string | number> };
      node.style = { ...(node.style ?? {}), 'font-size': `${size}px` };
      changed.set(next.id, size);
      steps++;
      m = await measure(d);
      // Any fit problem left on that part counts: off the page edge but still past the margin is not fixed.
      if (!fitIssues(m).some((i) => i.nodeId === named.nodeId)) {
        return [...changed].map(([nodeId, px]): Operation => ({ op: 'set', id: nodeId, path: 'style.font-size', value: `${px}px` }));
      }
    }
    return null;
  };

  const ops = (own.size ? await shrink((n) => own.has(n.id)) : null) ?? await shrink(() => true);
  return ops ? { ops, result: 'fixed' } : { ops: [], result: 'split-needed' };
}
