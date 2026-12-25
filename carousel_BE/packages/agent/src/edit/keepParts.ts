import { isBrandPart, PAGE_FOOTER_NAME, walkNodes, type ElementNode, type Node, type Page } from '@vb/schema';

/** What the user gave a slide, when an agent draws the slide again (plan 5.10, fault 8): it stays, and is not drawn by the agent. */

/** `below`: it lies behind the words. */
export type Kept = { node: Node; below: boolean };

/** Put there by the user, the same on several slides, or part of their brand line. */
export const isUserPart = (n: Node): boolean => !!n.mine || !!n.link || !!n.pinned || !!(n as ElementNode).brand;

const kids = (n: Node): Node[] => ((n as ElementNode).children ?? []);
const isFooter = (n: Node) => n.name === PAGE_FOOTER_NAME;
const saysSomething = (n: Node): boolean => [...walkNodes(n)].some((x) => !!(x as ElementNode).runs?.length && !isBrandPart(x));

/** Only a part that stands directly on the slide, at a place of its own, can stand on another drawing. */
const isPlaced = (n: Node): boolean => !!n.position || (n as ElementNode).style?.position === 'absolute';

/** `stuck`: parts locked as a whole that a new drawing would lose. */
export function keptParts(page: Page): { parts: Kept[]; stuck: string[] } {
  const all = kids(page.root);
  const own = (n: Node) => !isFooter(n) && isUserPart(n) && isPlaced(n);
  const words = all.findIndex((n) => !own(n) && !isFooter(n) && saysSomething(n));
  const parts = all.flatMap((node, i): Kept[] => (own(node) ? [{ node, below: words >= 0 && i < words }] : []));
  const safe = new Set(parts.flatMap((p) => [...walkNodes(p.node)].map((n) => n.id)));
  return { parts, stuck: [...walkNodes(page.root)].filter((n) => n.pinned && !safe.has(n.id)).map((n) => n.name ?? n.id) };
}

/** The slide without these parts: what the designer works on. */
export function withoutKept(page: Page, parts: Kept[]): Page {
  const ids = new Set(parts.map((p) => p.node.id));
  return ids.size ? { ...page, root: { ...page.root, children: kids(page.root).filter((n) => !ids.has(n.id)) } as Page['root'] } : page;
}

/** The new drawing with the user's parts, colours, fonts, and the background they picked by hand. */
export function withKept(page: Page, old: Page, parts: Kept[]): Page {
  const some = (below: boolean) => parts.filter((p) => p.below === below).map((p) => p.node);
  return {
    ...page, ...(old.tokens ? { tokens: old.tokens } : {}), ...(old.fonts ? { fonts: old.fonts } : {}), ...(old.locked ? { locked: old.locked } : {}),
    ...(old.locked?.includes('background') ? { background: old.background } : {}),
    root: { ...page.root, children: [...some(true), ...kids(page.root), ...some(false)] } as Page['root'],
  };
}
