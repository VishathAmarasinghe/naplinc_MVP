import type { ImageNode } from '@vb/schema';
import { resolveValue } from '../css.ts';
import { escapeAttr } from '../escape.ts';
import { idAttrs, nodeCss, styleAttr } from './box.ts';
import { computeCrop, shapeCss } from './crop.ts';
import type { NodeEnv } from './types.ts';

/** Frame style; a free image takes position and width from its page coordinates instead. */
function frameStyle(node: ImageNode, env: NodeEnv): Record<string, string> {
  const radius = shapeCss(node.frame.shape, node.frame, env.ctx.brand).slice('border-radius:'.length);
  const placed: Record<string, string> = node.position
    ? { overflow: 'hidden' }
    : { position: 'relative', overflow: 'hidden', width: `${node.frame.w}px` };
  return { ...placed, height: `${node.frame.h}px`, 'border-radius': radius, flex: 'none' };
}

function imgHtml(node: ImageNode, env: NodeEnv, natural: { width: number; height: number }): string {
  const c = computeCrop({ w: natural.width, h: natural.height }, node.frame, node.focus, node.zoom, node.flip);
  const css = [`position:absolute;left:${c.left}px;top:${c.top}px;width:${c.imgW}px;height:${c.imgH}px;max-width:none`];
  const f = node.filters;
  if (f && (f.brightness !== 100 || f.contrast !== 100 || f.saturation !== 100)) {
    css.push(`filter:brightness(${f.brightness}%) contrast(${f.contrast}%) saturate(${f.saturation}%)`);
  }
  if (node.flip) css.push('transform:scaleX(-1)');
  return `<img src="${escapeAttr(env.ctx.assetUrl(node.asset))}" alt="" draggable="false" style="${escapeAttr(css.join(';'))}">`;
}

/** An image node: a clipping frame, the cropped picture, then optional tint and fade layers. */
export function renderImage(node: ImageNode, env: NodeEnv): string {
  const natural = env.ctx.assets[node.asset];
  if (!natural) {
    const style = { ...frameStyle(node, env), display: 'flex', 'align-items': 'center', 'justify-content': 'center', background: '$panel', color: '$ink-muted' };
    return `<div${idAttrs(node)} data-vb-missing-image="${escapeAttr(node.asset)}"${styleAttr(nodeCss(node, env, style))}>Missing image</div>`;
  }
  let layers = '';
  if (node.tint) {
    layers += `<div style="${escapeAttr(`position:absolute;inset:0;background:${resolveValue(node.tint.color)};opacity:${node.tint.opacity}`)}"></div>`;
  }
  if (node.fade) {
    const { to, start, end } = node.fade;
    layers += `<div style="${escapeAttr(`position:absolute;inset:0;background:linear-gradient(to bottom, transparent ${start}%, ${resolveValue(to)} ${end}%)`)}"></div>`;
  }
  return `<div${idAttrs(node)}${styleAttr(nodeCss(node, env, frameStyle(node, env)))}>${imgHtml(node, env, natural)}${layers}</div>`;
}
