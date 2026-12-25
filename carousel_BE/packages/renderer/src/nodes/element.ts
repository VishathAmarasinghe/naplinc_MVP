import { ALLOW, type ElementNode, type Node } from '@vb/schema';
import { resolveValue } from '../css.ts';
import { escapeAttr } from '../escape.ts';
import { effectStyle } from '../effect.ts';
import { fillingDefs, fillingStyle, shapeFilling } from '../fill.ts';
import { idAttrs, nodeCss, styleAttr } from './box.ts';
import { plainRuns, renderList, renderRuns } from './runs.ts';
import type { NodeEnv } from './types.ts';

const SVG_TAGS = new Set<string>(ALLOW.svgTags);
const VOID_TAGS = new Set(['br']);

export function renderElement(node: ElementNode, env: NodeEnv, renderChild: (n: Node) => string): string {
  const isSvg = SVG_TAGS.has(node.tag);
  let attrs = '';
  let placed = node;
  if (isSvg) {
    let own = node.attrs ?? {};
    // CSS transforms replace the transform attribute, so a shape that has one takes its `move` and `angle` there.
    if ((node.move || node.angle) && own.transform && !node.style?.transform) {
      own = { ...own, transform: [node.move ? `translate(${node.move.x} ${node.move.y})` : '', node.angle ? `rotate(${node.angle})` : '', own.transform].filter(Boolean).join(' ') };
      placed = { ...node, move: undefined, angle: undefined };
    }
    for (const [name, value] of Object.entries(own)) attrs += ` ${name}="${escapeAttr(resolveValue(value))}"`;
  }
  const filled = node.filling ? { ...node.style, ...(isSvg ? shapeFilling(node) : fillingStyle(node.filling, env.tokens)) } : node.style;
  const effect = node.runs && !isSvg ? node.effect : undefined;
  const style = effect ? { ...filled, ...effectStyle(effect) } : filled;
  // The checks look for the edge of these letters, not for what is inside them.
  if (effect?.kind === 'hollow') attrs += ' data-vb-hollow';
  const open = `<${node.tag}${idAttrs(node)}${styleAttr(nodeCss(placed, env, style))}${attrs}>`;
  if (VOID_TAGS.has(node.tag)) return open;
  let inner = '';
  if (node.runs) inner = node.tag === 'text' ? plainRuns(node.runs) : node.list ? renderList(node.runs, node.list, node.style?.['text-align']) : renderRuns(node.runs);
  else for (const child of node.children ?? []) inner += renderChild(child);
  if (node.tag === 'svg') inner += fillingDefs(node);
  if (env.around) inner = env.around.before + inner + env.around.after;
  return `${open}${inner}</${node.tag}>`;
}
