import { CANVAS, catalogFont, FONT_ROLES, resolveFonts, type BrandKit, type DesignFonts, type Hex } from '@vb/schema';
import type { RenderCtx } from './context.ts';
import { tokensCss } from './css.ts';
import { escapeAttr } from './escape.ts';

/** Fontsource file slug: family lowercased with spaces as '-'. */
export const fontSlug = (family: string) => family.toLowerCase().replace(/\s+/g, '-');

/** CSS font stack for a brand family. */
export const fontStack = (family: string) => `'${family}',sans-serif`;

/** `'DM Serif Display',serif`: a hosted font with the generic family it belongs to. */
const roleStack = (family: string) => `'${family}',${catalogFont(family)?.generic ?? 'sans-serif'}`;

/** One `@font-face` per family and weight, brand fonts first, files named the fontsource way. The browser loads only the ones used. */
export function fontFaceCss(brand: BrandKit, filesBaseUrl: string, fonts?: DesignFonts, families: string[] = []): string {
  const seen = new Set<string>();
  const faces: string[] = [];
  const chosen = [...Object.values(fonts ?? {}).filter((f) => f !== undefined).map((f) => f.family), ...families].map((family) => ({ family, weights: catalogFont(family)?.weights ?? [] }));
  for (const font of [...Object.values(brand.fonts), ...chosen]) {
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

/** `--font-heading` and `--weight-heading` for every font job: what pages refer to instead of a font name. */
function fontVars(brand: BrandKit, fonts?: DesignFonts): string {
  const all = resolveFonts(fonts, brand);
  return FONT_ROLES.map((r) => `--font-${r}:${roleStack(all[r].family)};--weight-${r}:${all[r].weight}`).join(';');
}

/** Base rules: margin reset and the body and heading defaults (the design prompt states the brand's). */
function baseCss(brand: BrandKit, fonts?: DesignFonts): string {
  return [
    `:root{${fontVars(brand, fonts)}}`,
    '*{box-sizing:border-box;margin:0;padding:0}',
    `body{font-family:var(--font-body);${fonts?.body ? 'font-weight:var(--weight-body);' : ''}font-size:${brand.typeScale.body}px;line-height:${brand.lineHeight.body}}`,
    '[data-vb-page]{color:var(--ink)}',
    // A chosen heading font brings its own weight: many have only one, and the browser would fake a bold.
    `h1,h2,h3{font-family:var(--font-heading);${fonts?.heading ? 'font-weight:var(--weight-heading);' : ''}line-height:${brand.lineHeight.heading}}`,
    'img{display:block}',
  ].join('');
}

export function renderShell(args: {
  ctx: RenderCtx; tokens: Record<string, Hex>; fonts?: DesignFonts; /** Hosted fonts single parts name themselves. */ families?: string[]; pageId: string; toneVars: string; backgroundHtml: string; bodyHtml: string;
}): string {
  const { ctx, tokens, fonts, families, pageId, toneVars, backgroundHtml, bodyHtml } = args;
  const box = `position:relative;width:${CANVAS.w}px;height:${CANVAS.h}px;overflow:hidden`;
  const style = [box, tokensCss(tokens), toneVars].filter((p) => p !== '').join(';');
  return '<!doctype html><html><head><meta charset="utf-8">'
    + `<style>${baseCss(ctx.brand, fonts)}${fontFaceCss(ctx.brand, ctx.filesBaseUrl, fonts, families)}</style>`
    + `</head><body><div data-vb-page="${escapeAttr(pageId)}" style="${escapeAttr(style)}">${backgroundHtml}${bodyHtml}</div></body></html>`;
}
