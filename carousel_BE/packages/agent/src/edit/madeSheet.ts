import {
  COVER_LAYOUT, CLOSING_LAYOUT, FILLED_PAGE, FONT_ROLES, SHEET_LIMITS, SHEET_SIZES, StyleSheetSchema,
  type Design, type MeasuredNode, type PageMeasurement, type SheetSize, type StyleSheet,
} from '@vb/schema';
import { deepEqual } from '@vb/ops';
import { savedLook } from '../look.ts';
import { measureDesign } from '../renderCtx.ts';
import { styleSheetOf } from '../review/problems.ts';
import type { Runtime } from '../runtime.ts';

/** A style sheet for a carousel that was made without the agents (a template, pasted text), read from its slides by code. */

const clamp = (n: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, Math.round(n)));
/** The value most of them have. */
const usual = (xs: number[]): number | undefined => [...new Set(xs)].sort((a, b) => xs.filter((x) => x === b).length - xs.filter((x) => x === a).length)[0];
/** Names for layouts when the slides have fewer than a style sheet needs. */
const SPARE = ['text and picture', 'text only'];

export function sheetFrom(design: Design, measured: Record<string, PageMeasurement>, template: string | null): StyleSheet | null {
  const inner = design.pages.length > 2 ? design.pages.slice(1, -1) : design.pages;
  const textsOn = (ids: string[]): MeasuredNode[] => ids.flatMap((id) => (measured[id]?.nodes ?? []).filter((n) => n.kind === 'text' && !n.decoration));
  const heads = inner.flatMap((p) => { const h = textsOn([p.id]).filter((n) => n.role === 'headline').sort((a, b) => a.box.y - b.box.y)[0]; return h ? [h] : []; });
  const texts = textsOn(inner.map((p) => p.id));
  const size = (of: MeasuredNode[], role?: string) => usual(of.filter((n) => !role || n.role === role).flatMap((n) => (n.fontSizePx ? [Math.round(n.fontSizePx)] : [])));
  const to = (n: SheetSize, v: number) => clamp(v, SHEET_SIZES[n]);
  const title = to('title', size(heads) ?? 88);
  const body = to('body', size(texts, 'body') ?? 38);
  const sizes = {
    coverTitle: Math.max(title, to('coverTitle', size(textsOn([design.pages[0]!.id]), 'headline') ?? 120)), title, body,
    item: to('item', Math.max(body + 8, Math.min(title - 8, size(texts, 'title') ?? 52))), label: to('label', size(texts, 'label') ?? 32), number: to('number', size(texts, 'number') ?? 200),
  };
  const styles = JSON.stringify(inner.map((p) => p.root));
  const numbers = (re: RegExp) => [...styles.matchAll(re)].map((m) => Number(m[1])).filter((n) => n > 0);
  const grounds: { layers: StyleSheet['backgrounds'][number]['layers']; pages: string[] }[] = [];
  for (const p of inner) {
    if (!p.background.length || p.background.some((l) => l.type === 'image')) continue;
    const same = grounds.find((g) => deepEqual(g.layers, p.background));
    if (same) same.pages.push(p.id); else grounds.push({ layers: p.background, pages: [p.id] });
  }
  grounds.sort((a, b) => b.pages.length - a.pages.length);
  if (!grounds.length) grounds.push({ layers: [{ type: 'solid', color: '$bg' }], pages: [] });
  const layoutOf = (name = '') => (name.startsWith(`${FILLED_PAGE} `) ? name.split('/').at(-1)! : '');
  const names = [...new Set(inner.map((p) => layoutOf(p.root.name)).filter((n) => n && n !== COVER_LAYOUT && n !== CLOSING_LAYOUT))].slice(0, SHEET_LIMITS.layoutsMax);
  for (const n of SPARE) if (names.length < SHEET_LIMITS.layoutsMin) names.push(n);
  const made = StyleSheetSchema.safeParse({
    version: 1, mood: '', theme: design.theme, tokens: design.tokens,
    fonts: Object.fromEntries(FONT_ROLES.map((r) => [r, design.fonts?.[r] ?? design.fonts?.[r === 'body' ? 'body' : 'heading']])),
    sizes, margin: clamp(Math.min(...texts.map((n) => n.box.x).filter((x) => x > 0), 96), SHEET_LIMITS.margin),
    title: { align: usual(heads.map((h) => (Math.abs(h.box.x + h.box.w / 2 - 540) < 8 && h.box.x > 140 ? 1 : 0))) ? 'center' : 'left', top: clamp(usual(heads.map((h) => Math.round(h.box.y))) ?? 120, SHEET_LIMITS.titleTop) },
    line: clamp(usual(numbers(/"stroke-width":"(\d+(?:\.\d+)?)"/g)) ?? 4, SHEET_LIMITS.line), corner: clamp(usual(numbers(/"border-radius":"(\d+)px"/g)) ?? 0, SHEET_LIMITS.corner),
    drawing: 'As on the slides that are there.', pictures: '', footer: '',
    backgrounds: grounds.slice(0, SHEET_LIMITS.backgrounds).map((g, i) => ({ name: i ? 'B' : 'A', use: i ? 'some slides' : 'most slides', layers: g.layers, ink: 'ink' })),
    closing: 'As it is.', layouts: names.map((name) => ({ name, use: 'as on the slides that have it', sketch: '' })),
    slides: inner.map((p) => ({ slideId: p.id, layout: names.includes(layoutOf(p.root.name)) ? layoutOf(p.root.name) : names.at(-1)!, background: grounds[1]?.pages.includes(p.id) ? 'B' : 'A', visual: 'as it is' })),
    ...(template ? { origin: { way: 'template', leader: template, lenders: [], why: 'The user started from this template.' } } : {}),
  });
  if (!made.success) { console.warn('[sheet]', made.error.issues[0]?.path.join('.'), made.error.issues[0]?.message); return null; }
  return made.data;
}

/** The style sheet of the carousel; made from its slides the first time one is needed. It is saved with the change that needs it. */
export async function sheetFor(rt: Runtime, projectId: string, design: Design, pending: StyleSheet | null = null): Promise<StyleSheet | null> {
  const saved = await styleSheetOf(rt, projectId, design, pending);
  if (saved) return saved;
  const [measured, look] = await Promise.all([measureDesign(rt, projectId, design), savedLook(rt, projectId)]);
  return sheetFrom(design, Object.fromEntries(Object.entries(measured).map(([id, x]) => [id, x.m])), look?.template ?? null);
}
