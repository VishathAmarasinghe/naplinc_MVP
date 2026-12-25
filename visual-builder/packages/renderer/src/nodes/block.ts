import { brandToFill, getBlock, paletteFor, UnknownBlockError, validateBlockData, type BlockDef } from '@vb/blocks';
import type { BlockNode } from '@vb/schema';
import { escapeAttr, escapeHtml } from '../escape.ts';
import { idAttrs, nodeCss, styleAttr } from './box.ts';
import type { NodeEnv } from './types.ts';

const ERROR_STYLE: Record<string, string> = {
  border: '2px dashed #E4572E', 'border-radius': '12px', padding: '16px 20px', color: '#E4572E', 'font-size': '22px', 'line-height': '1.3',
};

function problem(node: BlockNode): string | null {
  let def: BlockDef<unknown>;
  try {
    def = getBlock(node.block);
  } catch (e) {
    if (e instanceof UnknownBlockError) return e.message;
    throw e;
  }
  const invalid = validateBlockData(node.block, node.data, node.design);
  if (invalid) return invalid;
  if (!def.designs.includes(node.design)) return `design "${node.design}" is not one of ${def.designs.join(', ')}`;
  return null;
}

/** A smart block: a wrapper the canvas can select, holding the block's own layout, or an error box naming the first issue. */
export function renderBlock(node: BlockNode, env: NodeEnv): string {
  const own: Record<string, string> = node.position ? {} : { width: '100%', ...(node.fill ? { // Never smaller than its content: a block too tall for the page then shows up in the checks.
    flex: '1 0 auto', display: 'flex', 'flex-direction': 'column' } : {}) };
  const open = `<div${idAttrs(node)} data-block="${escapeAttr(node.block)}" data-design="${escapeAttr(node.design)}"`;
  const issue = problem(node);
  if (issue) {
    return `${open} data-vb-block-error${styleAttr(nodeCss(node, env, { ...own, ...ERROR_STYLE }))}>`
      + `${escapeHtml(`${node.block}: ${issue}`)}</div>`;
  }
  const def = getBlock(node.block);
  const html = def.render(node.data, node.design, {
    blockId: node.id, tokens: env.tokens, brand: node.fill ? brandToFill(env.ctx.brand, node.data) : env.ctx.brand, icon: env.ctx.icon, palette: paletteFor(node.palette),
    ...(node.fill && !node.position ? { fill: true } : {}), ...(node.position?.w ? { width: node.position.w } : {}),
  });
  return `${open}${styleAttr(nodeCss(node, env, own))}>${html}</div>`;
}
