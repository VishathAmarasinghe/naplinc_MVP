import { validateBlockData } from '@vb/blocks';
import { checkTypeScaleConsistency, runLayoutChecks } from '@vb/checks';
import { PIXEL_DIFF_MAX_PERCENT, type CheckItem, type CheckReport, type Node } from '@vb/schema';
import type { BranchState, GraphState } from '../graph/types.ts';
import { measureDesign } from '../renderCtx.ts';
import type { Runtime } from '../runtime.ts';

function* walk(n: Node): Generator<Node> {
  yield n;
  if ('children' in n && Array.isArray(n.children)) for (const c of n.children as Node[]) yield* walk(c);
}

/**
 * Check v1 for a converted concept: sanitiser losses, block data, layout checks per page, type-scale consistency
 * across carousel pages and the round trip.
 * passed = no errors. (Spec 06 adds the claim check, similarity and the visual review.)
 */
export async function checkNodeV1(rt: Runtime, b: BranchState, s: GraphState): Promise<CheckReport> {
  const design = b.design!;
  const first = design.pages[0]!.id;
  const items: CheckItem[] = [];
  if (b.overLimit) items.push({ check: 'sanitise', severity: 'error', pageId: first, message: 'The HTML was over the element or size limit, so parts were cut' });
  for (const l of b.lost) {
    if (l.kind === 'limit') continue;
    items.push({ check: 'sanitise', severity: 'warning', pageId: first, message: `${l.what} at ${l.where}: ${l.reason}` });
  }
  for (const page of design.pages) {
    for (const n of walk(page.root)) {
      if (!('type' in n) || n.type !== 'block') continue;
      const problem = validateBlockData(n.block, n.data);
      if (problem) items.push({ check: 'schema', severity: 'error', pageId: page.id, nodeId: n.id, ...(n.name ? { nodeName: n.name } : {}), message: `Block ${n.block}: ${problem}` });
    }
  }
  const measured = await measureDesign(rt, s.projectId, design);
  for (const p of design.pages) if (measured[p.id]) items.push(...runLayoutChecks(design, p.id, measured[p.id]!.m, rt.brand));
  if (design.pages.length > 1) {
    items.push(...checkTypeScaleConsistency(design, Object.fromEntries(Object.entries(measured).map(([id, x]) => [id, x.m]))));
  }
  for (const t of b.roundTrip) {
    if (t.percent > PIXEL_DIFF_MAX_PERCENT) {
      items.push({ check: 'roundTrip', severity: 'warning', pageId: t.pageId, message: `The converted page differs from the model's HTML by ${t.percent.toFixed(2)}%`, measured: { percent: t.percent } });
    }
  }
  return {
    target: { draftId: b.conceptId }, passed: !items.some((i) => i.severity === 'error'), items, claims: design.claims, costUsd: 0,
  };
}
