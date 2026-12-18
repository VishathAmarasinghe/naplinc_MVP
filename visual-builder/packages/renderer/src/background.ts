import type { BackgroundLayer } from '@vb/schema';
import { resolveValue as v } from './css.ts';
import { escapeAttr } from './escape.ts';
import type { NodeEnv } from './nodes/index.ts';

function layerCss(layer: BackgroundLayer, env: NodeEnv): string {
  switch (layer.type) {
    case 'solid': return `background:${v(layer.color)}`;
    case 'gradient': return `background:linear-gradient(${layer.angle}deg, ${v(layer.from)}, ${v(layer.to)})`;
    case 'dots': return `background-image:radial-gradient(circle, ${v(layer.color)} 0 3px, transparent 3.5px);background-size:${layer.gap}px ${layer.gap}px;opacity:${layer.opacity}`;
    case 'image': {
      const url = env.ctx.assetUrl(layer.asset).replace(/['\\]/g, '\\$&');
      return `background:url('${url}') center/cover no-repeat;background-position:${layer.focus.x * 100}% ${layer.focus.y * 100}%`;
    }
    case 'overlay': return `background:${v(layer.color)};opacity:${layer.opacity}`;
  }
}

/** Page background layers, bottom to top, each filling the page. */
export function renderBackground(layers: BackgroundLayer[], env: NodeEnv): string {
  return layers.map((layer, i) => `<div data-vb-bg="${i}" style="${escapeAttr(`position:absolute;inset:0;${layerCss(layer, env)}`)}"></div>`).join('');
}
