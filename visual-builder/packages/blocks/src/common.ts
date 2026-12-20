// Small helpers shared by block render functions. Blocks may import only @vb/schema, so these
// mirror the renderer's escaping and token rules.
import { z } from 'zod';
import type { BrandKit } from '@vb/schema';
import type { BlockEnv } from './types.ts';

const HTML: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Escapes text or an attribute value. */
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => HTML[c]!);

/** `$accent` → `var(--accent)` everywhere in a CSS value. */
export const css = (value: string) => value.replace(/\$([a-z][a-z0-9-]*)/g, 'var(--$1)');

/** A style attribute from declarations, escaped. */
export const style = (...decls: string[]) => ` style="${esc(decls.filter(Boolean).join(';'))}"`;

export const itemAttr = (id: string) => ` data-vb-item="${esc(id)}"`;

/** A text field the canvas can edit in place. */
export const fieldAttr = (path: string) => ` data-vb-field="${esc(path)}"`;

export const text = (max: number) => z.string().max(max, `at most ${max} characters`);

export const list = <T extends z.ZodTypeAny>(item: T, min: number, max: number) =>
  z.array(item).min(min, `at least ${min}`).max(max, `at most ${max}`);

export const itemId = z.string().min(1);

export const headingFont = (env: BlockEnv) => `font-family:'${env.brand.fonts.heading.family}',sans-serif`;

export const px = (n: number) => `${n}px`;

/** Rounds to 2 decimals for stable percentages. */
export const pct = (value: number, max: number) => (max > 0 ? Math.round((value / max) * 10000) / 100 : 0);

/** Icon SVG markup sized to fill its box. */
export function svgFill(svg: string): string {
  return svg.replace(/^<svg\b/, '<svg width="100%" height="100%"');
}

/** An inline icon box, or a dashed placeholder when the set has no such icon. */
export function iconBox(env: BlockEnv, name: string, size: number, color: string): string {
  const box = `display:inline-flex;width:${size}px;height:${size}px;color:${css(color)};flex:none`;
  const svg = env.icon(name);
  if (svg === undefined) return `<span data-vb-missing-icon="${esc(name)}"${style(box, 'border:2px dashed currentColor;border-radius:8px')}></span>`;
  return `<span data-icon="${esc(name)}"${style(box)}>${svgFill(svg)}</span>`;
}

/** Text with at most `max` words. */
/** The description carries the limit so blockLimitsForPrompt can list it. */
export const maxWords = (max: number) =>
  z.string().min(1).refine((s) => s.trim().split(/\s+/).filter(Boolean).length <= max, `at most ${max} words`).describe(`maxWords:${max}`);

/** `decls` when the block fills the height it is given, else `otherwise`. */
export const whenFill = (env: BlockEnv, decls: string, otherwise = '') => (env.fill ? decls : otherwise);

const wordsIn = (v: unknown, key = ''): number => {
  if (typeof v === 'string') return key === 'id' || key === 'icon' ? 0 : v.length;
  if (Array.isArray(v)) return v.reduce((n: number, x) => n + wordsIn(x), 0);
  return v && typeof v === 'object' ? Object.entries(v).reduce((n, [k, x]) => n + wordsIn(x, k), 0) : 0;
};
const ROOMY_CHARS = 180;

/** The brand for a filling block: with few words, its text is one step up the type scale, so the page does not look empty. */
export function brandToFill(brand: BrandKit, data: unknown): BrandKit {
  if (wordsIn(data) > ROOMY_CHARS) return brand;
  const t = brand.typeScale;
  return { ...brand, typeScale: { ...t, caption: t.body, body: t.lead, lead: t.h3, h3: t.h2, h2: t.h1 } };
}
