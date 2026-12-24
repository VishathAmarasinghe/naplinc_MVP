import { CANVAS, type Node } from '@vb/schema';
import { styleToCss } from '../css.ts';
import { escapeAttr } from '../escape.ts';
import type { NodeEnv } from './types.ts';

/** Layout forced by where the node sits: the page box for the root, page coordinates for a free node. */
function forcedLayout(node: Node, env: NodeEnv): Record<string, string> {
  if (env.isRoot) return { position: 'absolute', left: '0', top: '0', width: `${CANVAS.w}px`, height: `${CANVAS.h}px` };
  const p = node.position;
  if (!p) return {};
  return {
    position: 'absolute', left: `${p.x}px`, top: `${p.y}px`, width: `${p.w}px`,
    ...(p.h !== undefined ? { height: `${p.h}px` } : {}),
    'z-index': String(p.z),
  };
}

/** The node's final inline CSS: forced layout first, then its own style. `move` comes first, then `angle`, then its own transform: a turned part moves straight. */
export function nodeCss(node: Node, env: NodeEnv, own: Record<string, string> | undefined): string {
  let style = own;
  const by = [node.move ? `translate(${node.move.x}px, ${node.move.y}px)` : '', node.angle ? `rotate(${node.angle}deg)` : ''].filter(Boolean);
  if (by.length) style = { ...own, transform: [...by, own?.['transform'] ?? ''].filter(Boolean).join(' ') };
  const css = styleToCss(style, forcedLayout(node, env));
  return node.hidden ? [css, 'visibility:hidden'].filter(Boolean).join(';') : css;
}

/** `data-vb-id`, `data-name` and `data-role`, escaped. */
export function idAttrs(node: Node): string {
  let out = ` data-vb-id="${escapeAttr(node.id)}"`;
  if (node.name) out += ` data-name="${escapeAttr(node.name)}"`;
  if (node.role) out += ` data-role="${escapeAttr(node.role)}"`;
  return out;
}

export const styleAttr = (css: string) => (css ? ` style="${escapeAttr(css)}"` : '');
