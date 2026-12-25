// Test helpers shared by the ops tests (not exported from the package).
import sampleJson from '../../schema/fixtures/sample-design.json' with { type: 'json' };
import type { Design, ElementNode, Node } from '@vb/schema';
import { findNode } from './tree.ts';

export const sample = (): Design => structuredClone(sampleJson) as unknown as Design;

export function find(d: Design, id: string): Node & Record<string, any> {
  const hit = findNode(d, id);
  if (!hit) throw new Error(`no node ${id}`);
  return hit.node as Node & Record<string, any>;
}

export const childIds = (d: Design, id: string) => ((find(d, id) as ElementNode).children ?? []).map((c) => c.id);

/** Design without the fields inverses do not restore: nextId, lockedTokens and every node's `locked`. */
export function comparable(d: Design): unknown {
  const copy = structuredClone(d) as Record<string, any>;
  delete copy.nextId;
  delete copy.lockedTokens;
  const strip = (n: Record<string, any>) => {
    delete n.locked;
    delete n.mine;
    for (const c of n.children ?? []) strip(c);
  };
  for (const p of copy.pages) { delete p.locked; strip(p.root); }
  return copy;
}

/** One empty page `p1` with the root `n1`. */
export function blank(): Design {
  const d = sample();
  return { ...d, format: { ...d.format, kind: 'single' }, claims: [], lockedTokens: [], nextId: 50, pages: [{ id: 'p1', background: [{ type: 'solid', color: '$bg' }], root: { id: 'n1', tag: 'div', children: [] } }] };
}
