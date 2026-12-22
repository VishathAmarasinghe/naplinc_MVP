import type { ElementNode, Node } from '@vb/schema';

const children = (n: Node): Node[] => ('children' in n && Array.isArray(n.children) ? n.children : []);

/** Prefix every id inside the svg's defs, and of a marker written outside them, with `<svgNodeId>-` and rewrite the url(#…) references to them (mutates). Returns the ids it refers to but does not define: a shape painted with one of them is not painted at all. */
export function prefixDefsIds(svg: ElementNode): string[] {
  const map = new Map<string, string>();
  const collect = (n: Node, inDefs: boolean) => {
    const el = n as ElementNode;
    const id = el.attrs?.['id'];
    if ((inDefs || el.tag === 'marker') && id) {
      const next = id.startsWith(`${svg.id}-`) ? id : `${svg.id}-${id}`;
      map.set(id, next);
      el.attrs!['id'] = next;
    }
    for (const c of children(n)) collect(c, inDefs || el.tag === 'defs');
  };
  collect(svg, false);
  const missing = new Set<string>();
  const rewrite = (n: Node) => {
    const el = n as ElementNode;
    if (el.attrs) {
      for (const [k, v] of Object.entries(el.attrs)) {
        if (k !== 'id' && v.includes('url(#')) el.attrs[k] = v.replace(/url\(#([\w-]+)\)/g, (m, ref: string) => {
          if (map.has(ref)) return `url(#${map.get(ref)})`;
          if (![...map.values()].includes(ref)) missing.add(ref);
          return m;
        });
      }
    }
    children(n).forEach(rewrite);
  };
  rewrite(svg);
  return [...missing];
}
