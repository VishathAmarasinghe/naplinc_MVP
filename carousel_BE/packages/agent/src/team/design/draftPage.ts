import {
  BackgroundLayerSchema, FOOTER_NOTE_MAX_CHARS, FOOTER_NOTE_MAX_WORDS, GRADIENTS, LAYOUT_PLAN_MAX_CHARS, PATTERN_SCALE, PATTERNS, TEXTURES, themeTokens,
  type BackgroundLayer, type BackgroundLayerLlm, type BrandKit, type Concept, type DesignDraft, type DesignLlm,
} from '@vb/schema';
import { JUMBO_USE } from '../../skills/fill.ts';

/** The theme and brand as a model reads them, and a page as a model writes it turned into a draft page. */

export const PAGE_SEPARATOR = '\n<!-- page -->\n';

/** Text-on-fill pairs from the tokens: `on-x` goes on `x`; ink goes on bg and panel. */
export function onColourPairs(tokens: Record<string, string>): string[] {
  const pairs = Object.keys(tokens).filter((k) => k.startsWith('on-') && tokens[k.slice(3)]).map((k) => `var(--${k}) on var(--${k.slice(3)})`);
  for (const fill of ['bg', 'panel']) if (tokens[fill] && tokens.ink) pairs.push(`var(--ink) on var(--${fill})`);
  return pairs;
}

/** Theme lines of the brand kit: the theme's colour tokens with their on-colour pairs. */
export function themeForPrompt(brand: BrandKit, theme = brand.defaultTheme): string {
  const tokens = themeTokens(brand, theme);
  return [
    `Colour tokens (theme "${theme}"; use as var(--name)): ${Object.entries(tokens).map(([k, v]) => `${k} ${v}`).join(', ')}.`,
    `Text on a filled shape: ${onColourPairs(tokens).join('; ')}.`,
  ].join('\n');
}

/** The brand kit without its colours (fonts, type scale, spacing, margins, radius): the same for every concept. */
export function brandKitForPrompt(brand: BrandKit): string {
  const body = brand.fonts.body;
  const heading = brand.fonts.heading;
  return [
    `Brand: ${brand.name}.`,
    `Fonts: headings "${heading.family}" (weights ${heading.weights.join(', ')}), body "${body.family}" (weights ${body.weights.join(', ')}). Use only these weights.`,
    `Document defaults: body text ${brand.typeScale.body}px "${body.family}" with line-height ${brand.lineHeight.body}; h1, h2, h3 use "${heading.family}" with line-height ${brand.lineHeight.heading}; text colour var(--ink).`,
    `Type scale (px): ${Object.entries(brand.typeScale).map(([k, v]) => `${k} ${v}${k === 'jumbo' ? ` (${JUMBO_USE})` : ''}`).join(', ')}. Minimum body size ${brand.minBody}px.`,
    `Spacing unit ${brand.spacing.unit}px; page margin ${brand.spacing.margin}px. Corner radius: small ${brand.radius.small}px, medium ${brand.radius.medium}px, large ${brand.radius.large}px.`,
    'The colour tokens of this concept\'s theme are under "This post" near the end.',
  ].join('\n');
}

/** The brand theme a concept's direction picks (vb4 P2.3); the default for a v3 concept or a theme the brand does not have. */
export function conceptTheme(brand: BrandKit, concept: Pick<Concept, 'direction'> | null | undefined): string {
  const t = concept?.direction?.theme;
  return t && brand.themes[t] ? t : brand.defaultTheme;
}

/** Models sometimes write the string "null" or "" for an unused field. */
export const present = (v: string | null): string | null => (v === null || v.trim() === '' || v.trim() === 'null' ? null : v);
export function layerColour(v: string | null): string | null {
  if (!v) return null;
  const t = v.trim();
  const m = t.match(/^var\(--([\w-]+)\)$/);
  if (m) return `$${m[1]}`;
  if (/^\$[\w-]+$/.test(t) || /^#[0-9a-fA-F]{6}$/.test(t)) return t;
  return null;
}

/** How strong a pattern and a texture are when nobody says so, as in the panels. */
const QUIET = { pattern: 0.15, texture: 0.12 } as const;
/** By its name in the list, or as it is written for people. */
const slugOf = (list: readonly { slug: string; name: string }[], asked: string | null): string | null => {
  const key = asked?.trim().toLowerCase();
  return list.find((x) => x.slug === key || x.name.toLowerCase() === key)?.slug ?? null;
};
const readyGradient = (name: string | null): BackgroundLayer | null => GRADIENTS.find((g) => g.slug === slugOf(GRADIENTS, name))?.layer ?? null;
/** What a named layer asks for and does not exist, in words; null when all is well. */
export function unknownLayer(l: BackgroundLayerLlm): string | null {
  const list = l.type === 'pattern' ? PATTERNS : l.type === 'texture' ? TEXTURES : l.type === 'gradient' && present(l.name) && !(layerColour(l.from) && layerColour(l.to)) ? GRADIENTS : null;
  return list && !slugOf(list, l.name) ? `there is no ${l.type} "${l.name ?? ''}" (${list.map((x) => x.slug).join(', ')})` : null;
}

/** "0.5,0.4" → the point to keep in view; the centre when it is missing or unreadable. */
function focusOf(v: string | null): { x: number; y: number } {
  const [x, y] = (v ?? '').split(',').map((n) => (n.trim() === '' ? NaN : Number(n)));
  const at = (n: number | undefined) => (n !== undefined && Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0.5);
  return { x: at(x), y: at(y) };
}

/**
 * The model's background layers, without the ones it filled with nonsense. A page always gets a base colour: without one
 * it is drawn on white, and the theme's light text disappears (live run 2026-12-20, a carousel's last page).
 */
export function toBackground(layers: BackgroundLayerLlm[]): BackgroundLayer[] {
  const out: BackgroundLayer[] = [];
  for (const l of layers) {
    const candidate = l.type === 'solid' ? { type: 'solid', color: layerColour(l.color) }
      : l.type === 'gradient' && readyGradient(l.name) ? readyGradient(l.name)
      : l.type === 'pattern' ? { type: 'pattern', pattern: slugOf(PATTERNS, l.name), color: layerColour(l.color) ?? '$ink', opacity: Math.min(l.opacity ?? QUIET.pattern, 1), ...(l.scale ? { scale: Math.min(PATTERN_SCALE[1], Math.max(PATTERN_SCALE[0], l.scale)) } : {}), ...(l.angle ? { angle: l.angle } : {}), ...(l.fade ? { fade: l.fade } : {}) }
      : l.type === 'texture' ? { type: 'texture', texture: slugOf(TEXTURES, l.name), color: layerColour(l.color) ?? '$ink', opacity: Math.min(l.opacity ?? QUIET.texture, 1) }
      : l.type === 'gradient' ? { type: 'gradient', angle: l.angle ?? 180, from: layerColour(l.from), to: layerColour(l.to) }
        : l.type === 'dots' ? { type: 'dots', gap: l.gap, color: layerColour(l.color), opacity: l.opacity }
          : l.type === 'image' ? { type: 'image', asset: present(l.asset), focus: focusOf(l.focus) }
            : { type: 'overlay', color: layerColour(l.color), opacity: l.opacity };
    const r = BackgroundLayerSchema.safeParse(candidate);
    if (r.success) out.push(r.data);
  }
  return out.some((l) => l.type === 'solid' || l.type === 'gradient' || l.type === 'image') ? out : [{ type: 'solid', color: '$bg' }, ...out];
}

/** The model's footer note, or undefined when empty or over the limit (≤ 5 words, ≤ 32 characters): a long note would crowd the footer. */
export function cleanFooterNote(v: string | null | undefined): string | undefined {
  const t = present(v ?? null)?.replace(/\s+/g, ' ').trim();
  if (!t) return undefined;
  if (t.length > FOOTER_NOTE_MAX_CHARS || t.split(' ').length > FOOTER_NOTE_MAX_WORDS) return undefined;
  return t;
}

/** concepts/<id>/layout-plan.md: each page's layoutPlan, for fix rounds and for people reading the run. */
export function layoutPlanText(pages: DesignDraft['pages']): string {
  return pages.map((p) => `## ${p.id}\n${p.layoutPlan ?? '(none)'}`).join('\n\n') + '\n';
}

/** The model's pages as draft pages with ids p1…: the plan clipped, the footer note cleaned, the background always with a base colour. */
export function toDraftPages(pages: DesignLlm['pages'], firstPage = 1): DesignDraft['pages'] {
  return pages.map((p, i) => {
    const plan = p.layoutPlan.trim().slice(0, LAYOUT_PLAN_MAX_CHARS);
    const note = cleanFooterNote(p.footerNote);
    return { id: `p${firstPage + i}`, html: p.html, background: toBackground(p.background), ...(plan ? { layoutPlan: plan } : {}), ...(note ? { footerNote: note } : {}) };
  });
}

export const draftHtml = (pages: DesignDraft['pages']): string => pages.map((p) => p.html ?? '').join(PAGE_SEPARATOR);
