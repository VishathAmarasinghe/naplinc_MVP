import { ALLOW, type ElementNode, type Node } from '@vb/schema';
import { resolveValue } from '../css.ts';
import { escapeAttr } from '../escape.ts';
import { idAttrs, nodeCss, styleAttr } from './box.ts';
import { plainRuns, renderRuns } from './runs.ts';
import type { NodeEnv } from './types.ts';

const SVG_TAGS = new Set<string>(ALLOW.svgTags);
const VOID_TAGS = new Set(['br']);

export function renderElement(node: ElementNode, env: NodeEnv, renderChild: (n: Node) => string): string {
  const isSvg = SVG_TAGS.has(node.tag);
  let attrs = '';
  if (isSvg) {
    for (const [name, value] of Object.entries(node.attrs ?? {})) attrs += ` ${name}="${escapeAttr(resolveValue(value))}"`;
  }
  const open = `<${node.tag}${idAttrs(node)}${styleAttr(nodeCss(node, env, node.style))}${attrs}>`;
  if (VOID_TAGS.has(node.tag)) return open;
  let inner = '';
  if (node.runs) inner = node.tag === 'text' ? plainRuns(node.runs) : renderRuns(node.runs);
  else for (const child of node.children ?? []) inner += renderChild(child);
  return `${open}${inner}</${node.tag}>`;
}
