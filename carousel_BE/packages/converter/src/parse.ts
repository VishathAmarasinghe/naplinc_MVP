import { parseFragment, serialize, type DefaultTreeAdapterMap } from 'parse5';

export type P5Node = DefaultTreeAdapterMap['childNode'];
export type P5Element = DefaultTreeAdapterMap['element'];
export type P5Text = DefaultTreeAdapterMap['textNode'];
export type P5Parent = DefaultTreeAdapterMap['parentNode'];
export type P5Fragment = DefaultTreeAdapterMap['documentFragment'];

export const SVG_NS = 'http://www.w3.org/2000/svg';

let svgContext: P5Element | null = null;
/** Parse a fragment; with `inSvg`, as children of an <svg> (so <g>, <path> … get the SVG namespace). */
export const parseHtml = (html: string, inSvg = false): P5Fragment => {
  if (!inSvg) return parseFragment(html);
  svgContext ??= (parseFragment('<svg></svg>').childNodes[0] as P5Element);
  return parseFragment(svgContext, html, {});
};
export const serializeHtml = (node: P5Parent): string => serialize(node);

export const isElement = (n: P5Node | P5Parent): n is P5Element => 'tagName' in n;
export const isText = (n: P5Node): n is P5Text => n.nodeName === '#text';
export const attr = (el: P5Element, name: string): string | undefined => el.attrs.find((a) => a.name === name)?.value;
export const isSvg = (el: P5Element) => el.namespaceURI === SVG_NS;

/** Replace `node` in its parent by `replacement` nodes (re-parented). */
export function replaceWith(node: P5Node, replacement: P5Node[]): void {
  const parent = node.parentNode as P5Parent | null;
  if (!parent) return;
  const i = parent.childNodes.indexOf(node);
  for (const r of replacement) (r as { parentNode: P5Parent | null }).parentNode = parent;
  parent.childNodes.splice(i, 1, ...replacement);
}
