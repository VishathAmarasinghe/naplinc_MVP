import { relativeLuminance, textTones, type BackgroundLayer, type BrandKit, type Hex, type Page } from '@vb/schema';
import type { RenderCtx } from './context.ts';

type Assets = RenderCtx['assets'];

/** Luminance (0–1) of a hex colour or `$token`; an unknown token counts as black. */
function lum(color: string, tokens: Record<string, Hex>): number {
  const hex = color.startsWith('$') ? tokens[color.slice(1)] : color;
  return hex ? relativeLuminance(hex) : 0;
}

/** Estimated brightness (0–1) of the background, walking its layers bottom to top. */
export function estimateBrightness(layers: BackgroundLayer[], assets: Assets, tokens: Record<string, Hex>): number {
  let b = 0;
  for (const layer of layers) {
    switch (layer.type) {
      case 'solid': b = lum(layer.color, tokens); break;
      case 'gradient': b = (lum(layer.from, tokens) + lum(layer.to, tokens)) / 2; break;
      case 'dots': break;
      case 'image': { const a = assets[layer.asset]; if (a) b = a.brightness; break; }
      case 'overlay': b = b * (1 - layer.opacity) + lum(layer.color, tokens) * layer.opacity; break;
    }
  }
  return b;
}

/**
 * Text tone for a page: 'light' means light text. An explicit page tone wins; `auto` (or unset) gives null when
 * there is no image layer (the theme's contrast is already validated), else picks from the estimated brightness.
 */
export function pageTextTone(page: Page, assets: Assets, tokens: Record<string, Hex>): 'light' | 'dark' | null {
  if (page.textTone === 'light' || page.textTone === 'dark') return page.textTone;
  if (!page.background.some((l) => l.type === 'image')) return null;
  return estimateBrightness(page.background, assets, tokens) < 0.5 ? 'light' : 'dark';
}

/** `--ink` and `--ink-muted` overrides for the tone, or '' for none. */
export function toneVars(tone: 'light' | 'dark' | null, brand: BrandKit): string {
  if (tone === null) return '';
  const t = tone === 'light' ? textTones(brand).onDark : textTones(brand).onLight;
  return `--ink:${t.ink};--ink-muted:${t['ink-muted']}`;
}
