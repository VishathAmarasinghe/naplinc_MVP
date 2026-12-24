import { TEXTURE_TILE, type BackgroundLayer, type Hex } from '@vb/schema';
import { resolveValue as v } from './css.ts';
import { escapeAttr } from './escape.ts';
import { gradientCss, patternCss, textureCss } from './fill.ts';
import type { RenderCtx } from './context.ts';

type Env = { ctx: Pick<RenderCtx, 'assetUrl'>; tokens: Record<string, Hex> };

/** One layer as CSS, for a slide and for the small pictures a user picks from. */
export function layerCss(layer: BackgroundLayer, env: Env): string {
  const strength = layer.opacity === undefined ? '' : `;opacity:${layer.opacity}`;
  switch (layer.type) {
    case 'solid': return `background:${v(layer.color)}${strength}`;
    case 'gradient': return `background:${gradientCss(layer)}${strength}`;
    case 'dots': return `background-image:radial-gradient(circle, ${v(layer.color)} 0 3px, transparent 3.5px);background-size:${layer.gap}px ${layer.gap}px;opacity:${layer.opacity}`;
    case 'pattern': return `background:${patternCss(layer, env.tokens)} 0 0/100% 100% no-repeat;opacity:${layer.opacity}`;
    case 'texture': return `background:${textureCss(layer.texture, layer.color, env.tokens)} 0 0/${TEXTURE_TILE * (layer.scale ?? 1)}px repeat;opacity:${layer.opacity}`;
    case 'image': {
      const url = env.ctx.assetUrl(layer.asset).replace(/['\\]/g, '\\$&');
      return `background:url('${url}') center/cover no-repeat;background-position:${layer.focus.x * 100}% ${layer.focus.y * 100}%${strength}`;
    }
    case 'overlay': return `background:${v(layer.color)};opacity:${layer.opacity}`;
  }
}

/** Page background layers, bottom to top, each filling the page. */
export function renderBackground(layers: BackgroundLayer[], env: Env): string {
  return layers.map((layer, i) => (layer.off ? '' : `<div data-vb-bg="${i}" style="${escapeAttr(`position:absolute;inset:0;${layerCss(layer, env)}`)}"></div>`)).join('');
}
