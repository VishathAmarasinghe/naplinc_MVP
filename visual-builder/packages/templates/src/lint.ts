import { attr, isElement, parseHtml, parseStyle, sanitise, type P5Element, type P5Parent } from '@vb/converter';
import { FONT_ROLES, paletteTokens, type TemplateSlide } from '@vb/schema';

const TOKENS = new Set(Object.keys(paletteTokens({ bg: '#FFFFFF', ink: '#000000', accent: '#000000' })));
const FONT_VARS = new Set(FONT_ROLES.map((r) => `var(--font-${r})`));
const WEIGHT_VARS = new Set(FONT_ROLES.map((r) => `var(--weight-${r})`));
const PAINT = new Set(['fill', 'stroke', 'stop-color']);
/** Paint that is no colour of its own. */
const FREE_PAINT = /^(none|transparent|currentcolor|url\(#[\w-]+\))$/i;

/**
 * What keeps a slide from following the theme: a colour or a font written into it, a colour the theme does not have,
 * words in the accent colour (which many palettes have too pale to read), markup the converter drops, or a slot that is
 * missing or already too long.
 */
export function lintSlide(html: string, slide: TemplateSlide): string[] {
  const out: string[] = [];
  for (const l of sanitise(html).lost) out.push(`${l.where}: ${l.what} is dropped (${l.reason})`);
  const texts = new Map<string, string>();
  let charts = 0;

  const checkValue = (where: string, prop: string, value: string, icon: boolean) => {
    const v = value.trim();
    if (prop === 'font-family') { if (!FONT_VARS.has(v)) out.push(`${where}: font-family:${v} must be ${[...FONT_VARS].join(', ')}`); return; }
    if (prop === 'font-weight') { if (!WEIGHT_VARS.has(v)) out.push(`${where}: font-weight:${v} must be ${[...WEIGHT_VARS].join(', ')}`); return; }
    if (/#[0-9a-f]{3,8}\b/i.test(v.replace(/url\(#[\w-]+\)/g, '')) || /\brgba?\(|\bhsla?\(/i.test(v)) out.push(`${where}: ${prop}:${v} has a fixed colour; use a theme colour like var(--ink)`);
    for (const m of v.matchAll(/var\(\s*--([\w-]+)\s*\)/g)) if (!TOKENS.has(m[1]!)) out.push(`${where}: var(--${m[1]}) is not a theme colour`);
    if (prop === 'color' && !icon && /^var\(--accent2?(-dark|-light)?\)$/.test(v)) out.push(`${where}: words in ${v} are hard to read on many palettes; use --ink, --ink-muted or --on-accent`);
    if (PAINT.has(prop) && !FREE_PAINT.test(v) && !/^var\(--[\w-]+\)$/.test(v)) out.push(`${where}: ${prop}="${v}" must be a theme colour or none`);
  };
  const textOf = (el: P5Parent): string => el.childNodes.map((n) => ('value' in n ? String((n as { value: string }).value) : isElement(n) ? (n.tagName === 'br' ? ' ' : textOf(n)) : '')).join('');
  const walk = (parent: P5Parent, above: string) => {
    for (const n of parent.childNodes) {
      if (!isElement(n)) continue;
      const el = n as P5Element;
      const name = attr(el, 'data-name');
      const where = `${slide.html}, ${name ?? `${el.tagName} in ${above}`}`;
      const block = attr(el, 'data-block');
      if (block !== undefined) {
        if (/"block"\s*:\s*"chart"/.test(block)) charts++;
        const fixed = /#[0-9a-f]{6}\b/i.exec(block);
        if (fixed) out.push(`${where}: ${fixed[0]} in its data is a fixed colour; use a theme colour like $ink`);
        for (const m of block.matchAll(/"\$([\w-]+)"/g)) if (!TOKENS.has(m[1]!)) out.push(`${where}: $${m[1]} is not a theme colour`);
      }
      if (name) texts.set(name, textOf(el).replace(/\s+/g, ' ').trim());
      for (const a of el.attrs) {
        if (a.name === 'style') for (const [p, v] of parseStyle(a.value)) checkValue(where, p, v, attr(el, 'data-icon') !== undefined);
        else if (PAINT.has(a.name) || a.name === 'font-family' || a.name === 'font-weight') checkValue(where, a.name, a.value, false);
      }
      walk(el, name ?? above);
    }
  };
  walk(parseHtml(html), 'the page');
  if (charts > 0 !== !!slide.live) out.push(`${slide.html}: ${charts ? 'has a chart, so its layout needs "live": true' : 'has "live": true but no chart block'}`);

  for (const [name, { max }] of Object.entries(slide.slots)) {
    const text = texts.get(name);
    if (!text) out.push(`${slide.html}: slot "${name}" has no text part with that data-name`);
    else if (text.length > max) out.push(`${slide.html}: slot "${name}" holds ${text.length} characters, over its own limit of ${max}`);
  }
  return out;
}
