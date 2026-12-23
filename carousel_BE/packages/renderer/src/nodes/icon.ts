import { svgFill } from '@vb/blocks';
import type { IconNode } from '@vb/schema';
import { escapeAttr } from '../escape.ts';
import { idAttrs, nodeCss, styleAttr } from './box.ts';
import type { NodeEnv } from './types.ts';

/** An inline icon from the set, coloured through `color`, or a dashed placeholder for a name the set lacks. */
export function renderIcon(node: IconNode, env: NodeEnv): string {
  const box = { display: 'inline-flex', width: `${node.size}px`, height: `${node.size}px`, color: node.color, flex: 'none' };
  const svg = env.ctx.icon(node.icon);
  if (svg === undefined) {
    const css = nodeCss(node, env, { ...box, border: '2px dashed currentColor', 'border-radius': '8px' });
    return `<span${idAttrs(node)} data-vb-missing-icon="${escapeAttr(node.icon)}"${styleAttr(css)}></span>`;
  }
  return `<span${idAttrs(node)}${styleAttr(nodeCss(node, env, box))}>${svgFill(svg)}</span>`;
}
