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
  const over = (value: number, strength = 1) => { b = b * (1 - strength) + value * strength; };
  for (const layer of layers) {
    if (layer.off) continue;
    switch (layer.type) {
      case 'solid': case 'overlay': over(lum(layer.color, tokens), layer.opacity); break;
      case 'gradient': { const all = [layer.from, ...(layer.via ?? []).map((s) => s.color), layer.to]; over(all.reduce((sum, c) => sum + lum(c, tokens), 0) / all.length, layer.opacity); break; }
      // Thin marks on the ground change its brightness little.
      case 'dots': case 'pattern': case 'texture': break;
      case 'image': { const a = assets[layer.asset]; if (a) over(a.brightness, layer.opacity); break; }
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
  if (!page.background.some((l) => l.type === 'image' && !l.off)) return null;
  return estimateBrightness(page.background, assets, tokens) < 0.5 ? 'light' : 'dark';
}

/** `--ink` and `--ink-muted` overrides for the tone, or '' for none. */
export function toneVars(tone: 'light' | 'dark' | null, brand: BrandKit): string {
  if (tone === null) return '';
  const t = tone === 'light' ? textTones(brand).onDark : textTones(brand).onLight;
  return `--ink:${t.ink};--ink-muted:${t['ink-muted']}`;
}
