import { isElement } from '@vb/ops';
import type { Design, Node, Page } from '@vb/schema';

export type Selection = { nodeId: string; itemId?: string } | null;
export type Hit = { nodeId: string; itemId?: string };

/** Nodes from the page root down to `nodeId`, or null when it is not in the design. */
export function pathTo(design: Design, nodeId: string): Node[] | null {
  const find = (node: Node, trail: Node[]): Node[] | null => {
    const here = [...trail, node];
    if (node.id === nodeId) return here;
    if (!isElement(node)) return null;
    for (const c of node.children ?? []) {
      const r = find(c, here);
      if (r) return r;
    }
    return null;
  };
  for (const page of design.pages) {
    const r = find(page.root, []);
    if (r) return r;
  }
  return null;
}

const pageOf = (design: Design, pageId: string): Page | undefined => design.pages.find((p) => p.id === pageId);
const named = (n: Node) => typeof (n as { name?: string }).name === 'string' && (n as { name?: string }).name !== '';

/** The hit's path on this page, or null when it is not there. */
function hitPath(design: Design, pageId: string, hit: Hit): Node[] | null {
  const page = pageOf(design, pageId);
  const path = pathTo(design, hit.nodeId);
  return page && path && path[0] === page.root ? path : null;
}

/** True when the selection is the hit or one of its ancestors. */
function contains(path: Node[], hit: Hit, current: Selection): boolean {
  if (!current) return false;
  if (current.itemId) return current.nodeId === hit.nodeId && current.itemId === hit.itemId;
  return path.some((n) => n.id === current.nodeId);
}

/** Click: the nearest named ancestor-or-self that is not the page root; the hit itself when there is none. Keeps a selection that already contains the hit. */
export function selectOnClick(design: Design, pageId: string, hit: Hit, current: Selection): Selection {
  const path = hitPath(design, pageId, hit);
  if (!path) return null;
  if (contains(path, hit, current)) return current;
  for (let i = path.length - 1; i >= 1; i--) if (named(path[i]!)) return { nodeId: path[i]!.id };
  return { nodeId: hit.nodeId };
}

/** Double-click inside the selection goes one level down: the next node on the path, or the hit item of a block. */
export function selectOnDoubleClick(design: Design, pageId: string, hit: Hit, current: Selection): Selection {
  const path = hitPath(design, pageId, hit);
  if (!path) return null;
  if (!current || !contains(path, hit, current)) return selectOnClick(design, pageId, hit, current);
  if (current.itemId) return current;
  const i = path.findIndex((n) => n.id === current.nodeId);
  if (i < path.length - 1) return { nodeId: path[i + 1]!.id };
  if (hit.itemId) return { nodeId: hit.nodeId, itemId: hit.itemId };
  return current; // already the deepest part: a text node starts editing
}

/** Up to the nearest named ancestor, or the parent when none is named; null from the page root. */
export function selectParent(design: Design, current: Selection): Selection {
  if (!current) return null;
  if (current.itemId) return { nodeId: current.nodeId };
  const path = pathTo(design, current.nodeId);
  if (!path || path.length < 2) return null;
  const ancestors = path.slice(0, -1);
  for (let i = ancestors.length - 1; i >= 0; i--) if (named(ancestors[i]!)) return { nodeId: ancestors[i]!.id };
  return { nodeId: ancestors[ancestors.length - 1]!.id };
}
