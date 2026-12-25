import type { BlockNode, Claim, ElementNode, Node, Page, SpacerNode } from '@vb/schema';
import { nodeKind } from './paths.ts';
import { isElement, subtreeIds } from './tree.ts';

type IdKind = 'n' | 'i';
/** Ids named after the copy itself. They need no counter, so they stay right when the copy is put on a newer design. */
const named = (as: string) => {
  let k = 0;
  return (kind: IdKind) => `${as}${kind}${++k}`;
};

/** Fresh ids for a part and everything in it; `ids` collects old → new. What points inside the copy keeps pointing inside it. */
function renew(root: Node, fresh: (kind: IdKind) => string, ids: Map<string, string>, keepRoot = false): void {
  const groups = new Map<string, string>();
  const renewItems = (v: unknown) => {
    if (Array.isArray(v)) v.forEach(renewItems);
    else if (v && typeof v === 'object') {
      const o = v as Record<string, unknown>;
      if (typeof o.id === 'string') {
        const id = fresh('i');
        ids.set(o.id, id);
        o.id = id;
      }
      Object.values(o).forEach(renewItems);
    }
  };
  const visit = (n: Node, own: boolean) => {
    if (!own) {
      const id = fresh('n');
      ids.set(n.id, id);
      n.id = id;
    }
    if (n.group) {
      const group = groups.get(n.group) ?? n.id;
      groups.set(n.group, group);
      n.group = group;
    }
    if (nodeKind(n) === 'block') renewItems((n as BlockNode).data);
    if (isElement(n)) (n.children ?? []).forEach((c) => visit(c, false));
  };
  visit(root, keepRoot);
  const point = (n: Node) => {
    if (nodeKind(n) === 'spacer') (n as SpacerNode).forId = ids.get((n as SpacerNode).forId) ?? (n as SpacerNode).forId;
    if (n.position) {
      const h = n.position.home;
      n.position.home = { parentId: ids.get(h.parentId) ?? h.parentId, afterId: h.afterId === null ? null : (ids.get(h.afterId) ?? h.afterId) };
    }
    if (isElement(n)) (n.children ?? []).forEach(point);
  };
  point(root);
}

/** A page with fresh ids for itself, every part and every block item. */
export function copyPage(page: Page, as: string, fresh: (kind: IdKind) => string = named(as)): { page: Page; ids: Map<string, string> } {
  const copy = structuredClone(page);
  const ids = new Map([[page.id, as]]);
  copy.id = as;
  renew(copy.root, fresh, ids);
  return { page: copy, ids };
}

/**
 * A part to put somewhere else, on this page or another one: fresh ids, not locked, and its claims with it. The copy
 * belongs to no group; whoever copies several parts groups the copies.
 */
export function copyNode(node: Node, as: string, claims: Claim[] = []): { node: Node; claims: Claim[] } {
  const copy = structuredClone(node);
  // A place kept for a part that left it belongs to the original.
  const strip = (n: Node) => {
    delete n.locked;
    delete n.pinned;
    if (!isElement(n)) return;
    const el = n as ElementNode;
    if (el.children) { el.children = el.children.filter((c) => nodeKind(c) !== 'spacer'); el.children.forEach(strip); }
  };
  strip(copy);
  delete copy.group;
  delete copy.link;
  const ids = new Map([[node.id, as]]);
  copy.id = as;
  renew(copy, named(as), ids, true);
  const inside = new Set(subtreeIds(node));
  return { node: copy, claims: claims.filter((c) => inside.has(c.nodeId) && ids.has(c.nodeId)).map((c) => ({ ...structuredClone(c), nodeId: ids.get(c.nodeId)! })) };
}
