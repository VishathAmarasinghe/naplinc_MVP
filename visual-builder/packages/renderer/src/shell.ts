import { CANVAS, type BrandKit, type Hex } from '@vb/schema';
import type { RenderCtx } from './context.ts';
import { tokensCss } from './css.ts';
import { escapeAttr } from './escape.ts';

/** Fontsource file slug: family lowercased with spaces as '-'. */
export const fontSlug = (family: string) => family.toLowerCase().replace(/\s+/g, '-');

/** CSS font stack for a brand family. */
export const fontStack = (family: string) => `'${family}',sans-serif`;

/** One `@font-face` per family and weight, in brand order, files named the fontsource way. */
export function fontFaceCss(brand: BrandKit, filesBaseUrl: string): string {
  const seen = new Set<string>();
  const faces: string[] = [];
  for (const font of Object.values(brand.fonts)) {
    const slug = fontSlug(font.family);
    for (const weight of font.weights) {
      const key = `${font.family}|${weight}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const url = `${filesBaseUrl}/fonts/${slug}/${slug}-latin-${weight}-normal.woff2`;
      faces.push(`@font-face{font-family:'${font.family}';font-style:normal;font-weight:${weight};font-display:block;src:url('${url}') format('woff2')}`);
    }
  }
  return faces.join('');
}

/** Base rules: margin reset and the brand's body and heading defaults (the design prompt states these). */
function baseCss(brand: BrandKit): string {
  const body = brand.fonts['body']!;
  const heading = brand.fonts['heading'] ?? body;
  return [
    '*{box-sizing:border-box;margin:0;padding:0}',
    `body{font-family:${fontStack(body.family)};font-size:${brand.typeScale.body}px;line-height:${brand.lineHeight.body}}`,
    '[data-vb-page]{color:var(--ink)}',
    `h1,h2,h3{font-family:${fontStack(heading.family)};line-height:${brand.lineHeight.heading}}`,
    'img{display:block}',
  ].join('');
}

export function renderShell(args: {
  ctx: RenderCtx; tokens: Record<string, Hex>; pageId: string; toneVars: string; backgroundHtml: string; bodyHtml: string;
}): string {
  const { ctx, tokens, pageId, toneVars, backgroundHtml, bodyHtml } = args;
  const box = `position:relative;width:${CANVAS.w}px;height:${CANVAS.h}px;overflow:hidden`;
  const style = [box, tokensCss(tokens), toneVars].filter((p) => p !== '').join(';');
  return '<!doctype html><html><head><meta charset="utf-8">'
    + `<style>${baseCss(ctx.brand)}${fontFaceCss(ctx.brand, ctx.filesBaseUrl)}</style>`
    + `</head><body><div data-vb-page="${escapeAttr(pageId)}" style="${escapeAttr(style)}">${backgroundHtml}${bodyHtml}</div></body></html>`;
}
