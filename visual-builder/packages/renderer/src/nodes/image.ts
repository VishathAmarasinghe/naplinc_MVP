import { EMPTY_PICTURE, FRAME_OUTLINES, pictureArea, type ImageNode } from '@vb/schema';
import { resolveValue } from '../css.ts';
import { escapeAttr } from '../escape.ts';
import { dataUrl } from '../fill.ts';
import { idAttrs, nodeCss, styleAttr } from './box.ts';
import { computeCrop, shapeCss } from './crop.ts';
import type { NodeEnv } from './types.ts';

const n = (v: number) => String(Math.round(v * 100) / 100 + 0);
/** Frames with an edge of their own: the picture stands inside. */
const hasEdge = (shape: ImageNode['frame']['shape']) => shape === 'polaroid' || shape === 'phone' || shape === 'laptop';

/** Frame style; a free image takes position and width from its page coordinates instead. */
function frameStyle(node: ImageNode, env: NodeEnv): Record<string, string> {
  const { shape, w, h } = node.frame;
  const radius = shapeCss(shape, node.frame, env.ctx.brand).slice('border-radius:'.length);
  const overflow = hasEdge(shape) ? 'visible' : 'hidden';
  const placed: Record<string, string> = node.position ? { overflow } : { position: 'relative', overflow, width: `${w}px` };
  return { ...placed, height: `${h}px`, 'border-radius': radius, flex: 'none' };
}

/** The outline of a shape that is cut out, as a mask that stretches with the frame. */
function maskCss(shape: ImageNode['frame']['shape']): string {
  const o = FRAME_OUTLINES[shape];
  return o ? `mask:${dataUrl(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${o.w} ${o.h}' preserveAspectRatio='none'><path d='${o.d}'/></svg>`)} 0 0/100% 100% no-repeat` : '';
}

/** What is drawn around the picture, and how round the corners of the picture itself are. */
function edge(frame: ImageNode['frame']): { under: string; over: string; radius: number } {
  const s = Math.min(frame.w, frame.h);
  const box = (css: string) => `<div style="position:absolute;${css}"></div>`;
  switch (frame.shape) {
    case 'polaroid': return { under: box(`inset:0;background:#FFFFFF;border-radius:${n(s * 0.012)}px;box-shadow:0 ${n(s * 0.02)}px ${n(s * 0.06)}px rgba(0,0,0,0.22)`), over: '', radius: 0 };
    case 'phone': return {
      under: box(`inset:0;background:#15171C;border-radius:${n(s * 0.15)}px;box-shadow:0 ${n(s * 0.03)}px ${n(s * 0.09)}px rgba(0,0,0,0.28)`),
      over: box(`left:36%;top:${n(s * 0.075)}px;width:28%;height:${n(s * 0.065)}px;border-radius:${n(s * 0.04)}px;background:#15171C`), radius: s * 0.108,
    };
    case 'laptop': return {
      under: box(`left:8%;right:8%;top:0;bottom:7%;background:#15171C;border-radius:${n(s * 0.045)}px ${n(s * 0.045)}px 0 0`)
        + box(`left:0;right:0;bottom:0;height:7%;background:#C9CDD3;border-radius:${n(s * 0.012)}px ${n(s * 0.012)}px ${n(s * 0.05)}px ${n(s * 0.05)}px`)
        + box(`left:43%;width:14%;bottom:4.4%;height:2.6%;background:#A9AEB6;border-radius:0 0 ${n(s * 0.02)}px ${n(s * 0.02)}px`),
      over: '', radius: s * 0.012,
    };
    default: return { under: '', over: '', radius: 0 };
  }
}

function imgHtml(node: ImageNode, env: NodeEnv, natural: { width: number; height: number }): string {
  const c = computeCrop({ w: natural.width, h: natural.height }, pictureArea(node.frame), node.focus, node.zoom, node.flip);
  const css = [`position:absolute;left:${c.left}px;top:${c.top}px;width:${c.imgW}px;height:${c.imgH}px;max-width:none`];
  const f = node.filters;
  if (f && (f.brightness !== 100 || f.contrast !== 100 || f.saturation !== 100)) {
    css.push(`filter:brightness(${f.brightness}%) contrast(${f.contrast}%) saturate(${f.saturation}%)`);
  }
  if (node.flip) css.push('transform:scaleX(-1)');
  return `<img src="${escapeAttr(env.ctx.assetUrl(node.asset))}" alt="" draggable="false" style="${escapeAttr(css.join(';'))}">`;
}

/** Hills and a sun: here belongs a picture. */
const waiting = `<div style="position:absolute;inset:0;background:var(--panel)"><div style="position:absolute;inset:0;background:var(--ink);opacity:0.08"></div>`
  + `<svg viewBox="0 0 24 24" style="position:absolute;left:50%;top:50%;width:26%;height:26%;transform:translate(-50%, -50%);opacity:0.45" fill="none" stroke="var(--ink)" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="M3.5 17.5l5-4.5 3.5 3 4-4.5 4.5 4.5"/></svg></div>`;

/** An image node: a clipping frame, the cropped picture, then optional tint and fade layers. */
export function renderImage(node: ImageNode, env: NodeEnv): string {
  const natural = env.ctx.assets[node.asset];
  const empty = node.asset === EMPTY_PICTURE;
  if (!natural && !empty) {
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
  let inside = `${natural ? imgHtml(node, env, natural) : waiting}${layers}`;
  if (hasEdge(node.frame.shape)) {
    const { under, over, radius } = edge(node.frame);
    const a = pictureArea(node.frame);
    inside = `${under}<div style="position:absolute;left:${n(a.x)}px;top:${n(a.y)}px;width:${n(a.w)}px;height:${n(a.h)}px;overflow:hidden;border-radius:${n(radius)}px">${inside}</div>${over}`;
  }
  const css = [nodeCss(node, env, frameStyle(node, env)), maskCss(node.frame.shape)].filter(Boolean).join(';');
  return `<div${idAttrs(node)}${empty ? ' data-vb-waiting=""' : ''}${styleAttr(css)}>${inside}</div>`;
}
