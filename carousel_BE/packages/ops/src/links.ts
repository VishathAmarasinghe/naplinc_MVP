import type { Design, ElementNode, Node, Operation } from '@vb/schema';
import { copyNode } from './copy.ts';
import { findNode, walk } from './tree.ts';

/**
 * A part that is the same on several slides stands on each of them, and the copies have the same link. What is changed on one
 * is changed on all, or this one is let go and stays different from then on.
 */

type Hit = { pageId: string; root: Node; path: number[] };

/** The linked part that a node is or is in, with the way from there to the node. */
export function linkedAround(design: Design, id: string): Hit | null {
  const visit = (n: Node, at: { root: Node; path: number[] } | null): { root: Node; path: number[] } | null => {
    const here = at ?? (n.link ? { root: n, path: [] } : null);
    if (n.id === id) return here;
    for (const [i, c] of ((n as ElementNode).children ?? []).entries()) {
      const found = visit(c, here && { root: here.root, path: [...here.path, i] });
      if (found) return found;
      if (c.id === id) return null;
    }
    return null;
  };
  const page = findNode(design, id)?.page;
  const hit = page && visit(page.root, null);
  return hit ? { pageId: page.id, ...hit } : null;
}

/** Every copy of a linked part, in the order of the slides. */
export function copiesOf(design: Design, link: string | undefined): { pageId: string; node: Node }[] {
  if (!link) return [];
  const out: { pageId: string; node: Node }[] = [];
  walk(design, (node, { page }) => { if (node.link === link) out.push({ pageId: page.id, node }); });
  return out;
}

const kind = (n: Node) => ('tag' in n ? n.tag : n.type);
const SHARED = new Set<Operation['op']>(['set', 'setRuns', 'delete', 'scale']);
/** What belongs to one slide only. */
const OWN = /^(link|group|name|pinned|hidden|brand)$/;

/** `here`: linked parts that are changed on this slide only. A part that is drawn anew keeps its link, and the copies are drawn anew too. */
export function spread(design: Design, ops: Operation[], here: (id: string) => boolean): Operation[] {
  const apart = new Set<string>();
  return ops.flatMap((op): Operation[] => {
    if (!('id' in op) || !(SHARED.has(op.op) || op.op === 'replace') || (op.op === 'set' && OWN.test(op.path))) return [op];
    const hit = linkedAround(design, op.id);
    if (!hit) return [op];
    // A page number is another one on every slide, though it is one part.
    if (op.op === 'setRuns' && (op.counted || hit.root.brand === 'page')) return [op];
    if (here(hit.root.id)) {
      if (apart.has(hit.root.id) || op.op === 'delete') return [op];
      apart.add(hit.root.id);
      return [{ op: 'set', id: hit.root.id, path: 'link', value: undefined }, op];
    }
    const keep = (node: Node, like: Node): Node => ({ ...node, ...(like.link ? { link: like.link } : {}), ...(like.name && !node.name ? { name: like.name } : {}), ...(like.mine ? { mine: like.mine } : {}) }) as Node;
    const others = copiesOf(design, hit.root.link).filter((c) => c.node.id !== hit.root.id).flatMap(({ node }) => {
      let n: Node | undefined = node;
      let mine: Node | undefined = hit.root;
      for (const i of hit.path) { n = (n as ElementNode | undefined)?.children?.[i]; mine = (mine as ElementNode).children?.[i]; }
      return n && mine && kind(n) === kind(mine) ? [n.id] : [];
    });
    if (op.op === 'replace') {
      const was = (id: string) => findNode(design, id)!.node;
      return [{ ...op, node: keep(op.node, was(op.id)) }, ...others.map((id): Operation => ({ op: 'replace', id, node: keep(copyNode(op.node, `${op.node.id}${id}`).node, was(id)) }))];
    }
    return [op, ...others.map((id) => ({ ...op, id }) as Operation)];
  });
}
