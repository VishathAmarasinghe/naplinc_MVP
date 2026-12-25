import type { Design, ElementNode, FontRole, Operation, Run } from '@vb/schema';
import { FONT_CATALOG, FONT_ROLES, resolveFonts, walkNodes, type BrandKit } from '@vb/schema';
import { isDrawn } from './geometry.ts';
import { elementFor } from './slides.ts';
import { anchored } from './anchor.ts';
import { colorName } from './names.ts';
import { isElementNode } from './part.ts';
import { chainNow, edit, nodeOf } from './store.ts';
import { hasWords, styleOfWords, styleWords } from './typing.ts';

/** Reading and setting how a text looks: what the bar above the page needs. */

/** Words in a drawing keep their look in attributes, other texts in their style. */
export function fieldFor(id: string, css: string): string {
  const [node, el] = [nodeOf(id) as ElementNode | null, elementFor(id)];
  const inDrawing = !!el && isDrawn(el);
  const name = inDrawing && css === 'color' ? 'fill' : css;
  return inDrawing && node?.style?.[css] === undefined ? `attrs.${name}` : `style.${css}`;
}

export function setLook(id: string, values: Record<string, string | undefined>, label: string, key?: string): void {
  const ops = Object.entries(values).map(([css, value]): Operation => ({ op: 'set', id, path: fieldFor(id, css), value }));
  anchored(id, key ? `look:${id}:${key}` : undefined, label, (opts) => edit(ops, opts));
}

/** One change of anything else that belongs to a part: a picture's zoom, the colour of an icon. */
export function setField(id: string, path: string, value: unknown, label: string, slider = false): void {
  edit([{ op: 'set', id, path, value }], { label, ...(slider ? { key: `field:${id}:${path}` } : {}) });
}

/** What the part, or the nearest box around it, says about a property, in its own words: a colour of the palette stays one. */
export function said(id: string, css: string): string | undefined {
  for (const n of chainNow(id)) if (isElementNode(n) && n.style?.[css] !== undefined) return n.style[css];
  return undefined;
}

/** The look of the whole text; words that had their own value for it follow. */
export function setWhole(id: string, css: string, value: string, run: 'bold' | 'italic' | 'color', label: string): void {
  const runs = ((nodeOf(id) as ElementNode | null)?.runs ?? []) as Run[];
  const op: Operation = { op: 'set', id, path: fieldFor(id, css), value };
  if (runs.some((r) => r[run] !== undefined)) styleWords(id, { [run]: undefined }, label, { also: [op] });
  else anchored(id, undefined, label, (opts) => edit([op], opts));
}

export function setColor(id: string, value: string): void {
  if (hasWords(id)) styleWords(id, { color: value as Run['color'] }, 'Colour words');
  else setWhole(id, 'color', value, 'color', 'Change colour');
}

/** Of the chosen words when some are chosen, else of the whole text. */
export function isBold(id: string, look: LookNow): boolean { return (hasWords(id) && styleOfWords(id, 'bold') === true) || look.weight >= 600; }
export function isItalic(id: string, look: LookNow): boolean { return hasWords(id) ? styleOfWords(id, 'italic') === true : look.italic; }
export function toggleBold(id: string, look: LookNow): void {
  if (hasWords(id)) styleWords(id, { bold: styleOfWords(id, 'bold') ? undefined : true }, 'Bold');
  else setWhole(id, 'font-weight', isBold(id, look) ? '400' : '700', 'bold', 'Bold');
}
export function toggleItalic(id: string, look: LookNow): void {
  const on = isItalic(id, look);
  if (hasWords(id)) styleWords(id, { italic: on ? undefined : true }, 'Italic');
  else setWhole(id, 'font-style', on ? 'normal' : 'italic', 'italic', 'Italic');
}
export const setCaps = (id: string, on: boolean): void => setLook(id, { 'text-transform': on ? 'uppercase' : 'none' }, 'Capitals');
export const setOpacity = (id: string, see: number): void => setLook(id, { opacity: see === 0 ? undefined : String(Math.round(100 - see) / 100) }, 'Change transparency', 'opacity');
export function setSize(id: string, v: number): void {
  if (v >= 6 && v <= 600) setLook(id, { 'font-size': fieldFor(id, 'font-size').startsWith('attrs') ? String(v) : `${v}px` }, 'Change text size', 'size');
}

type Line = 'underline' | 'strike';
const LINES: Record<Line, string> = { underline: 'underline', strike: 'line-through' };
const ownLines = (id: string) => ((nodeOf(id) as ElementNode | null)?.style?.['text-decoration'] ?? '').split(/\s+/);
export const hasLine = (id: string, line: Line): boolean => styleOfWords(id, line) === true || ownLines(id).includes(LINES[line]);
/** Under or through the words. A line the whole box has is put on its words first, so that some can lose it. */
export function toggleLine(id: string, line: Line): void {
  const label = line === 'underline' ? 'Underline' : 'Strike through';
  const on = hasLine(id, line);
  const box = (Object.keys(LINES) as Line[]).filter((k) => ownLines(id).includes(LINES[k]));
  if (!box.length) { styleWords(id, { [line]: on ? undefined : true }, label); return; }
  const spread = Object.fromEntries(box.map((k) => [k, true]));
  const words = hasWords(id);
  if (!words) { styleWords(id, { ...spread, [line]: on ? undefined : true }, label, { also: [{ op: 'set', id, path: 'style.text-decoration', value: undefined }] }); return; }
  const runs = ((nodeOf(id) as ElementNode).runs ?? []).map((r) => ({ ...r, ...spread }));
  edit([{ op: 'setRuns', id, runs }, { op: 'set', id, path: 'style.text-decoration', value: undefined }], { label });
  styleWords(id, { ...spread, [line]: on ? undefined : true }, label);
}

export type LookNow = {
  size: number; color: string; weight: number; italic: boolean; caps: boolean; align: string;
  /** Share of the font size, as CSS `em`; and lines as a multiple of the size. */
  letter: number; line: number; opacity: number; family: string; inDrawing: boolean;
};

export const hex = (rgb: string): string => {
  const m = /rgba?\((\d+), (\d+), (\d+)/.exec(rgb);
  return m ? `#${m.slice(1, 4).map((n) => Number(n).toString(16).padStart(2, '0')).join('').toUpperCase()}` : '#000000';
};

export function lookOf(id: string): LookNow | null {
  const el = elementFor(id);
  if (!el) return null;
  const cs = el.ownerDocument.defaultView!.getComputedStyle(el);
  const size = parseFloat(cs.fontSize);
  const inDrawing = isDrawn(el);
  return {
    size, inDrawing, color: hex(inDrawing ? cs.fill : cs.color), weight: Number.parseInt(cs.fontWeight, 10) || 400,
    italic: cs.fontStyle === 'italic', caps: cs.textTransform === 'uppercase',
    align: { start: 'left', end: 'right' }[cs.textAlign] ?? cs.textAlign,
    letter: (parseFloat(cs.letterSpacing) || 0) / size, line: cs.lineHeight === 'normal' ? 1.2 : parseFloat(cs.lineHeight) / size,
    opacity: Number(cs.opacity), family: /^\s*['"]?([^'",]+)/.exec(cs.fontFamily)?.[1]?.trim() ?? '',
  };
}

const ROLE_NAMES: Record<FontRole, string> = { heading: 'Titles', secondary: 'Subtitles', body: 'Body text', accent: 'Accent' };
export type FontOption = { family: string; use: string | null; values: { 'font-family': string; 'font-weight': string } };

/** The fonts of this post by their job, then every other font the export can show. */
export function fontOptions(design: Design, brand: BrandKit, weight: number): FontOption[] {
  const roles = resolveFonts(design.fonts, brand);
  const mine = FONT_ROLES.map((r): FontOption => ({ family: roles[r].family, use: ROLE_NAMES[r], values: { 'font-family': `var(--font-${r})`, 'font-weight': `var(--weight-${r})` } }));
  const known = new Set<string>();
  const own = mine.filter((f) => !known.has(f.family) && known.add(f.family));
  const near = (weights: number[]) => weights.reduce((b, w) => (Math.abs(w - weight) < Math.abs(b - weight) ? w : b), weights[0]!);
  return [...own, ...FONT_CATALOG.filter((f) => !known.has(f.family)).map((f): FontOption => ({
    family: f.family, use: null, values: { 'font-family': `'${f.family}',${f.generic}`, 'font-weight': String(near(f.weights)) },
  }))];
}

export type Swatch = { value: string; color: string; name: string };

export function swatches(design: Design, tokens: Design['tokens'] = design.tokens): { own: Swatch[]; used: Swatch[] } {
  const byColor = new Map<string, Swatch>();
  for (const name of ['ink', 'accent', 'accent2', 'bg', 'ink-muted', 'on-accent', 'panel', ...Object.keys(tokens)]) {
    const color = tokens[name]?.toUpperCase();
    if (color && !byColor.has(color)) byColor.set(color, { value: `$${name}`, color, name: colorName(name) });
  }
  const used = new Set<string>();
  for (const p of design.pages) for (const n of walkNodes(p.root)) {
    const { style, attrs, runs } = n as ElementNode;
    for (const v of [...Object.values(style ?? {}), ...Object.values(attrs ?? {}), ...(runs ?? []).map((r) => r.color ?? '')]) for (const m of v.matchAll(/#[0-9a-f]{6}\b/gi)) used.add(m[0].toUpperCase());
  }
  return { own: [...byColor.values()], used: [...used].filter((c) => !byColor.has(c)).slice(0, 24).map((c) => ({ value: c, color: c, name: c })) };
}
