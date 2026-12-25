import type { Node } from '@vb/schema';

export type NodeKind = 'element' | 'image' | 'icon' | 'block' | 'spacer';

export function nodeKind(node: Node): NodeKind {
  return ((node as { type?: NodeKind }).type ?? 'element');
}

const COMMON = [/^(name|role|move|angle|hidden|pinned|group|link|over|brand)$/, /^move\.(x|y)$/, /^position\.(x|y|w|h|z)$/];
const BY_KIND: Record<NodeKind, RegExp[]> = {
  element: [/^(list|anchor|filling)$/, /^style\.[a-z-]+$/, /^attrs\.[A-Za-z-]+$/],
  image: [/^(asset|frame(\.(w|h|shape|radius))?|focus(\.(x|y))?|zoom|flip|filters(\.(brightness|contrast|saturation))?|tint|fade)$/],
  icon: [/^(icon|size|color)$/],
  block: [/^(design|palette)$/, /^data(\.[A-Za-z0-9_]+)*$/],
  spacer: [],
};

/** May a `set` op write this path on this node? */
export function isAllowedPath(node: Node, path: string): boolean {
  return [...COMMON, ...BY_KIND[nodeKind(node)]].some((re) => re.test(path));
}

const isIndex = (s: string) => /^\d+$/.test(s);

export function getAt(obj: unknown, segs: string[]): unknown {
  let cur: unknown = obj;
  for (const s of segs) {
    if (cur === null || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string, unknown>)[s];
  }
  return cur;
}

/** Set a nested value, creating containers on the way; `undefined` deletes the key. */
export function setAt(obj: Record<string, unknown>, segs: string[], value: unknown): void {
  let cur: Record<string, unknown> = obj;
  for (let i = 0; i < segs.length - 1; i++) {
    const s = segs[i]!;
    let next = cur[s];
    if (next === null || typeof next !== 'object') {
      if (value === undefined) return;
      next = isIndex(segs[i + 1]!) ? [] : {};
      cur[s] = next;
    }
    cur = next as Record<string, unknown>;
  }
  const last = segs[segs.length - 1]!;
  if (value === undefined) {
    if (Array.isArray(cur) && isIndex(last)) cur.splice(Number(last), 1);
    else delete cur[last];
  } else {
    cur[last] = value;
  }
}
