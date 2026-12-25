import {
  isBrandPart, isFilledPage, PAGE_FOOTER_NAME, SHEET_LIMITS, SHEET_SIZES,
  type Design, type ElementNode, type Node, type Operation, type Page, type SheetSize, type StyleSheet,
} from '@vb/schema';
import { findNode, isElement } from './tree.ts';

/** "Only here · All slide titles" (docs/carousel-frontend-plan.md 5.5), and the corners and lines of the whole carousel. */

type PageRole = NonNullable<Page['role']>;
const roleOf = (design: Design, i: number): PageRole => design.pages[i]!.role ?? (i === 0 ? 'cover' : i === design.pages.length - 1 && design.pages.length > 2 ? 'closing' : 'content');

export type Job = { /** What tells the texts of one job from the others. */ key: string; name: string };
/** Text roles as a person calls them, many of them. */
const NAMES: Record<string, string> = {
  headline: 'slide titles', title: 'subtitles', subtitle: 'subtitles', body: 'body texts', label: 'labels', caption: 'captions', source: 'source lines', number: 'numbers', brand: 'names',
};

type Text = { page: Page; index: number; node: ElementNode; job: string | null; footer: boolean };
/** Every text in HTML with the job it has. Words in drawings have the size their drawing needs. */
function textsOf(design: Design): Text[] {
  return design.pages.flatMap((page, index) => {
    const out: Text[] = [];
    const visit = (n: Node, around: string | null, footer: boolean): void => {
      if (!isElement(n) || n.tag === 'svg' || n.role === 'decoration') return;
      // A title written as a box with one part per line: the parts have the job of the box.
      const job = n.role ?? around;
      const low = footer || n.name === PAGE_FOOTER_NAME;
      if (n.runs) out.push({ page, index, node: n, job, footer: low });
      for (const c of n.children ?? []) visit(c, NAMES[job ?? ''] ? job : null, low);
    };
    visit(page.root, null, false);
    return out;
  });
}

const looks = (n: ElementNode) => JSON.stringify(['font-size', 'font-family', 'font-weight', 'text-transform'].map((k) => n.style?.[k] ?? null));
function jobOf(design: Design, t: Text): Job | null {
  // The cover is louder than the rest, on purpose: its title is a job of its own.
  if (t.footer) return t.node.name ? { key: `footer ${t.node.name}`, name: `“${t.node.name}” in the footers` } : null;
  if (t.job && NAMES[t.job]) return roleOf(design, t.index) === 'cover' ? null : { key: t.job, name: NAMES[t.job]! };
  return t.job || t.node.style?.['font-size'] === undefined ? null : { key: `look ${looks(t.node)}`, name: 'texts that look like this' };
}

/** The texts on other slides that do the same job as this one, before it was changed. Null: it is the only one. */
export function sameJob(design: Design, id: string): { name: string; ids: string[] } | null {
  const texts = textsOf(design);
  const me = texts.find((t) => t.node.id === id);
  const job = me && jobOf(design, me);
  if (!me || !job) return null;
  const linked = findNode(design, id)?.node.link;
  const ids = texts.filter((t) => t.page.id !== me.page.id && !t.node.pinned && !(linked && t.node.link === linked) && jobOf(design, t)?.key === job.key).map((t) => t.node.id);
  return ids.length ? { name: job.name, ids } : null;
}

// ── Corners and lines ────────────────────────────────────────────────────────────────────────────────────────────

/** From here a radius makes a pill or a circle, whatever the corners of the carousel are. */
const PILL_MIN = 100;
/** A thicker line is a shape. */
const LINE_MAX = 24;
const PX = /(\d+(?:\.\d+)?)px/g;
type Place = { id: string; path: string; value: string };
/** Each once: a box that is round at two corners is one box. */
const valuesIn = (v: string, max: number) => [...new Set([...v.matchAll(PX)].map((m) => Number(m[1])).filter((n) => n > 0 && n < max))];
const often = (xs: number[]): number | null => {
  const count = new Map<number, number>();
  for (const x of xs) count.set(x, (count.get(x) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? null;
};

function places(design: Design, wanted: (path: string) => boolean): Place[] {
  const out: Place[] = [];
  const visit = (n: Node): void => {
    // The user's own name and photo keep their shape, and what has a padlock keeps everything.
    if (n.pinned || isBrandPart(n) || !isElement(n)) return;
    for (const [group, values] of [['style', n.style], ['attrs', n.attrs]] as const) for (const [k, value] of Object.entries(values ?? {})) if (wanted(`${group}.${k}`)) out.push({ id: n.id, path: `${group}.${k}`, value });
    n.children?.forEach(visit);
  };
  for (const p of design.pages) visit(p.root);
  return out;
}
const isCorner = (path: string) => /^style\.border(-\w+-\w+)?-radius$/.test(path);
const isLine = (path: string) => /^style\.border(-(top|right|bottom|left))?(-width)?$/.test(path) || /^(style|attrs)\.stroke-width$/.test(path);
const plain = (p: Place) => (p.path === 'attrs.stroke-width' && /^\d+(\.\d+)?$/.test(p.value.trim()) ? `${p.value.trim()}px` : p.value);

/** The corner most boxes have; null when no box is rounded. */
export const cornersOf = (design: Design): number | null => often(places(design, isCorner).flatMap((p) => valuesIn(p.value, PILL_MIN)));
/** The line most borders and drawings have; null when there is none. */
export const linesOf = (design: Design): number | null => often(places(design, isLine).flatMap((p) => valuesIn(plain(p), LINE_MAX)));

const round = (n: number) => Math.round(n * 10) / 10;
function scaled(design: Design, wanted: (path: string) => boolean, was: number | null, to: number, least: number, max: number): Operation[] {
  if (!was || was === to) return [];
  return places(design, wanted).flatMap((p): Operation[] => {
    const next = plain(p).replace(PX, (m, n: string) => (Number(n) > 0 && Number(n) < max ? `${Math.min(max - 1, Math.max(least, round((Number(n) * to) / was)))}px` : m));
    if (next === plain(p)) return [];
    return [{ op: 'set', id: p.id, path: p.path, value: p.path === 'attrs.stroke-width' ? next.replace(/px$/, '') : next }];
  });
}
/** Every rounded corner grows or shrinks with the usual one, so inner boxes stay in step. Pills and circles stay. */
export const cornerOps = (design: Design, to: number): Operation[] => scaled(design, isCorner, cornersOf(design), to, 1, PILL_MIN);
export const lineOps = (design: Design, to: number): Operation[] => scaled(design, isLine, linesOf(design), to, 0.5, LINE_MAX);

// ── What the agents draw on with ─────────────────────────────────────────────────────────────────────────────────

const SIZE_OF: Partial<Record<string, SheetSize>> = { headline: 'title', title: 'item', body: 'body', label: 'label' };
const px = (v: string | undefined) => { const m = /^(\d+(?:\.\d+)?)px$/.exec(v?.trim() ?? ''); return m ? Math.round(Number(m[1])) : null; };
const inside = (n: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, Math.round(n)));

/** Sizes, corners and lines of the style sheet after a change that reached every slide. One slide alone changes nothing here. */
export function sheetSizesAfter(sheet: StyleSheet, before: Design, after: Design): Pick<StyleSheet, 'sizes' | 'corner' | 'line'> {
  const sizes = { ...sheet.sizes };
  const usual = (d: Design, job: string) => {
    const all = textsOf(d).filter((t) => !t.footer && t.job === job && roleOf(d, t.index) === 'content' && !isFilledPage(t.page)).map((t) => px(t.node.style?.['font-size']));
    return all.length > 1 && all.every((x) => x !== null && x === all[0]) ? all[0]! : null;
  };
  for (const [job, size] of Object.entries(SIZE_OF) as [string, SheetSize][]) {
    const now = usual(after, job);
    if (now !== null && now !== usual(before, job)) sizes[size] = inside(now, SHEET_SIZES[size]);
  }
  const moved = (now: number | null, was: number | null, sheetHas: number, limits: readonly [number, number]) => (now !== null && was !== null && now !== was ? inside((sheetHas * now) / was, limits) : sheetHas);
  const corner = moved(cornersOf(after), cornersOf(before), sheet.corner, SHEET_LIMITS.corner);
  return { sizes, corner, line: moved(linesOf(after), linesOf(before), sheet.line, SHEET_LIMITS.line) };
}
