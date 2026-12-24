import type { Design, ElementNode, Node, Page } from '@vb/schema';

export type NodeHit = { node: Node; page: Page; parent: ElementNode | null; index: number };
export type WalkCtx = { page: Page; parent: ElementNode | null; index: number };

export function isElement(node: Node): node is ElementNode {
  const type = (node as { type?: string }).type;
  return type === undefined || type === 'element';
}

/** Visit every node of every page, parents before children. */
export function walk(design: Design, fn: (node: Node, ctx: WalkCtx) => void): void {
  const visit = (node: Node, ctx: WalkCtx) => {
    fn(node, ctx);
    if (isElement(node)) (node.children ?? []).forEach((child, index) => visit(child, { page: ctx.page, parent: node, index }));
  };
  for (const page of design.pages) visit(page.root, { page, parent: null, index: 0 });
}

export function findNode(design: Design, id: string): NodeHit | null {
  let hit: NodeHit | null = null;
  walk(design, (node, ctx) => {
    if (!hit && node.id === id) hit = { node, ...ctx };
  });
  return hit;
}

/** The part itself and everything around it, from the inside out; empty when the page does not hold it. */
export function chainOf(root: Node, id: string): Node[] {
  if (root.id === id) return [root];
  if (!isElement(root)) return [];
  for (const child of root.children ?? []) {
    const inner = chainOf(child, id);
    if (inner.length) return [...inner, root];
  }
  return [];
}

export function findPage(design: Design, pageId: string): { page: Page; index: number } | null {
  const index = design.pages.findIndex((p) => p.id === pageId);
  return index < 0 ? null : { page: design.pages[index]!, index };
}

/** Ids of a node and all its descendants. */
export function subtreeIds(node: Node): string[] {
  const out: string[] = [];
  const visit = (n: Node) => {
    out.push(n.id);
    if (isElement(n)) (n.children ?? []).forEach(visit);
  };
  visit(node);
  return out;
}

export function isInSubtree(root: Node, id: string): boolean {
  return subtreeIds(root).includes(id);
}

/** Id of the sibling just before `index` in `parent`, or null when first. */
export function prevSiblingId(parent: ElementNode, index: number): string | null {
  return index > 0 ? parent.children![index - 1]!.id : null;
}
