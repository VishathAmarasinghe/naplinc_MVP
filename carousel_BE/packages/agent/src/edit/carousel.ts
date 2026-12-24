import { deepEqual, subtreeHasLock } from '@vb/ops';
import {
  PAGE_FOOTER_NAME, StorylineSchema, StorySlideSchema, StyleSheetSchema, walkNodes,
  type CopyText, type Design, type Node, type Operation, type Page, type SlideJob, type Storyline, type StorySlide, type StyleSheet,
} from '@vb/schema';
import { z } from 'zod';
import { STYLE_FILE } from '../review/problems.ts';
import type { Runtime } from '../runtime.ts';
import { fold } from '../team/copy.ts';
import { STORYLINE_FILE } from '../team/content/words.ts';
import { footerGroup, isPageNumber, isStepNumber, pageNumberFor, stampFooter } from '../team/design/footer.ts';
import { stepOf } from '../team/storyline.ts';

/**
 * A finished carousel as its makers saw it, for changes after the fact (docs/carousel-plan.md phase 3): which slide of the
 * storyline each page is, with the words that are on it now, and what follows by code when slides move or a footer changes.
 */

type Plan = StyleSheet['slides'][number];
export type SavedSlide = { slide: StorySlide; plan: Plan | null };
const SLIDES_FILE = 'source/slides.json';
const SlidesSchema = z.record(z.object({ slide: StorySlideSchema, plan: StyleSheetSchema.shape.slides.element.nullable() }).strict());

const readJson = async (rt: Runtime, projectId: string, file: string): Promise<unknown> => {
  const buf = await rt.store.readProjectFile(projectId, file);
  if (!buf) return null;
  try { return JSON.parse(buf.toString('utf8')); } catch { return null; }
};

/** What each page was made from, by page id. Pages keep their ids when they move. */
export const saveSlides = (rt: Runtime, projectId: string, slides: Record<string, SavedSlide>): Promise<void> => rt.store.writeProjectFile(projectId, SLIDES_FILE, JSON.stringify(slides, null, 2));
export async function readSlides(rt: Runtime, projectId: string): Promise<Record<string, SavedSlide>> {
  const saved = SlidesSchema.safeParse(await readJson(rt, projectId, SLIDES_FILE));
  if (saved.success) return saved.data;
  // A carousel saved before slides were remembered: page p3 was the third slide.
  const [story, sheet] = await Promise.all([readJson(rt, projectId, STORYLINE_FILE), readJson(rt, projectId, STYLE_FILE)]);
  const plans = StyleSheetSchema.safeParse(sheet).data?.slides ?? [];
  return Object.fromEntries((StorylineSchema.safeParse(story).data?.slides ?? []).map((slide, i): [string, SavedSlide] => [`p${i + 1}`, { slide, plan: plans.find((x) => x.slideId === slide.id) ?? null }]));
}

export const pageRoleAt = (i: number, total: number): NonNullable<Page['role']> => (i === 0 ? 'cover' : i === total - 1 ? 'closing' : 'content');

type Texty = Node & { runs?: { text: string }[]; children?: Node[] };
const own = (n: Texty) => (Array.isArray(n.runs) ? n.runs.map((r) => r.text).join('').replace(/\s+/g, ' ').trim() : '');
export type PageText = { id: string; role: string | undefined; text: string; locked: boolean };

/** The words of a page as a person reads them: a title in several parts is one text; footer and decoration are left out. */
export function textsOf(page: Page): PageText[] {
  const visit = (node: Node): PageText[] => {
    const n = node as Texty;
    if (n.name === PAGE_FOOTER_NAME || n.name === 'Footer' || n.name === 'Signature' || n.role === 'decoration' || n.role === 'brand') return [];
    if (n.role === 'headline' && n.children?.length) {
      const parts = [...walkNodes(n)] as Texty[];
      const text = parts.map(own).filter(Boolean).join(' ');
      return text ? [{ id: n.id, role: 'headline', text, locked: parts.some((x) => x.locked?.includes('runs')) }] : [];
    }
    const text = own(n);
    return [...(text ? [{ id: n.id, role: n.role, text, locked: !!n.locked?.includes('runs') }] : []), ...(n.children ?? []).flatMap(visit)];
  };
  return visit(page.root);
}

const KINDS: Record<string, CopyText['kind']> = { title: 'item', subtitle: 'item', body: 'detail', label: 'label', caption: 'label', source: 'source', number: 'item' };

/** A slide of the storyline with the words that are on the page now: edits by hand and in chat count, what is gone is gone. */
export function slideNow(design: Design, index: number, saved: StorySlide | undefined, step: { n: number; of: number } | null): StorySlide {
  const page = design.pages[index]!;
  const total = design.pages.length;
  const texts = textsOf(page).filter((t) => !isPageNumber(t.text, { index, total }) && !isStepNumber(t.text, step));
  const all = fold(texts.map((t) => t.text).join(' \n '));
  const head = texts.find((t) => t.role === 'headline');
  const role = pageRoleAt(index, total);
  const factsOf = (id: string) => design.claims.filter((c) => c.nodeId === id).flatMap((c) => c.factIds);
  const kept = (saved?.texts ?? []).filter((t) => all.includes(fold(t.text)));
  const said = fold([saved?.title.text ?? '', ...kept.map((t) => t.text)].join(' \n '));
  const added = texts.filter((t) => t !== head && !said.includes(fold(t.text))).map((t): CopyText => ({
    id: `${page.id}-${t.id}`, text: t.text, kind: KINDS[t.role ?? ''] ?? 'small', required: t.role !== 'label', factIds: factsOf(t.id), note: '', ...(t.locked ? { byUser: true as const } : {}),
  }));
  const kind = role === 'cover' ? 'headline' : 'title';
  const same = saved && head && fold(head.text) === fold(saved.title.text);
  const title: CopyText = same || (saved && !head) ? { ...saved!.title, kind }
    : { id: saved?.title.id ?? `${page.id}-title`, text: head?.text ?? texts[0]?.text ?? page.id, kind, required: true, factIds: head ? factsOf(head.id) : [], note: '', ...(head?.locked ? { byUser: true as const } : {}) };
  const ids = new Set([title, ...kept, ...added].map((t) => t.id));
  const job: SlideJob = role !== 'content' ? role : saved && saved.job !== 'cover' && saved.job !== 'closing' ? saved.job : 'point';
  return {
    id: page.id, job, message: saved?.message ?? title.text, note: saved?.note ?? '', title, texts: [...kept, ...added],
    groups: (saved?.groups ?? []).map((g) => ({ ...g, textIds: g.textIds.filter((x) => ids.has(x)) })).filter((g) => g.textIds.length),
    showable: (saved?.showable ?? []).map((v) => ({ ...v, labelIds: v.labelIds.filter((x) => ids.has(x)) })),
  };
}

/** The storyline of the carousel as it is now, its slides named by their page ids; null for a design nobody wrote one for. */
export async function carouselNow(rt: Runtime, projectId: string, design: Design): Promise<{ story: Storyline; saved: Record<string, SavedSlide> } | null> {
  const parsed = StorylineSchema.safeParse(await readJson(rt, projectId, STORYLINE_FILE));
  if (!parsed.success) return null;
  const story = parsed.data;
  const saved = await readSlides(rt, projectId);
  const jobs = stepsOf(design, saved);
  const slides = design.pages.map((p, i) => slideNow(design, i, saved[p.id]?.slide, jobs(p.id)));
  const closing = textsOf(design.pages.at(-1)!).map((t) => fold(t.text)).join('\n');
  const callToAction = story.callToAction && closing.includes(fold(story.callToAction)) ? story.callToAction : null;
  if (callToAction) slides.at(-1)!.texts = slides.at(-1)!.texts.filter((t) => fold(t.text) !== fold(callToAction));
  return { story: { ...story, coverOptions: [], callToAction, slides }, saved };
}

/** Which step a page is, of how many, by the jobs its slides had. */
export function stepsOf(design: Design, saved: Record<string, SavedSlide>): (pageId: string) => { n: number; of: number } | null {
  const slides = design.pages.map((p) => ({ id: p.id, job: saved[p.id]?.slide.job ?? 'point' })) as Storyline['slides'];
  return (id) => stepOf({ slides }, id);
}

// ── What code changes along ──────────────────────────────────────────────────────────────────────────────────────

/** Moves that bring the pages into this order. */
export function orderOps(now: string[], want: string[]): Operation[] {
  const at = [...now];
  return want.flatMap((id, i): Operation[] => {
    if (at[i] === id) return [];
    at.splice(at.indexOf(id), 1);
    at.splice(i, 0, id);
    return [{ op: 'movePage', pageId: id, afterId: want[i - 1] ?? null }];
  });
}

/** The page and step numbers written on the slides, put right after slides were added, moved or removed. `design` has the new order. */
export function numberOps(before: Design, design: Design, saved: Record<string, SavedSlide>): Operation[] {
  const [was, now] = [stepsOf(before, saved), stepsOf(design, saved)];
  return design.pages.flatMap((p, i) => {
    const old = { index: before.pages.findIndex((x) => x.id === p.id), total: before.pages.length };
    if (old.index < 0) return [];
    const [a, b] = [was(p.id), now(p.id)];
    const visit = (node: Node, footer: boolean): Operation[] => {
      const n = node as Texty;
      const inFooter = footer || n.name === PAGE_FOOTER_NAME;
      const text = own(n);
      const set = (to: string): Operation[] => (to === text ? [] : [{ op: 'setRuns', id: n.id, runs: [{ ...n.runs![0]!, text: to }] }]);
      if (text && isPageNumber(text, old) && (inFooter || /\D/.test(text))) return set(pageNumberFor(text, i + 1, design.pages.length));
      if (text && a && !inFooter && isStepNumber(text, a)) return b ? set(stepText(text, b)) : [];
      return (n.children ?? []).flatMap((c) => visit(c, inFooter));
    };
    return visit(p.root, false);
  });
}
function stepText(text: string, to: { n: number; of: number }): string {
  const values = [to.n, to.of];
  return text.replace(/\d+/g, (m) => { const v = values.shift(); return v === undefined ? m : m.length > 1 && m.startsWith('0') ? String(v).padStart(m.length, '0') : String(v); });
}

const onePage = (design: Design, page: Page): Design => ({ ...design, pages: [page] });
const backgroundAt = (sheet: StyleSheet, page: Page) => sheet.backgrounds.find((b) => deepEqual(b.layers, page.background)) ?? sheet.backgrounds[0]!;

/**
 * The footer is the same on every slide between the cover and the closing: when an edit changed it on one of them, the others
 * get it too, each with its own page number. `held`: slides whose footer the user edited by hand.
 */
export function footerOps(before: Design, design: Design, sheet: StyleSheet): { ops: Operation[]; from: string | null; held: string[] } {
  const inner = design.pages.slice(1, -1);
  const footerOf = (d: Design, id: string) => { const p = d.pages.find((x) => x.id === id); return p ? footerGroup(onePage(d, p)) : null; };
  const model = inner.find((p) => footerOf(before, p.id) && !deepEqual(footerOf(before, p.id), footerOf(design, p.id)));
  if (!model) return { ops: [], from: null, held: [] };
  const held: string[] = [];
  let nextId = design.nextId;
  const ops = inner.flatMap((p): Operation[] => {
    const mine = footerOf(design, p.id);
    if (p === model || !mine) return [];
    if (subtreeHasLock(mine)) { held.push(p.id); return []; }
    const index = (x: Page) => design.pages.findIndex((y) => y.id === x.id);
    const made = stampFooter({ ...onePage(design, p), nextId }, { design: onePage(design, model), index: index(model) }, {
      index: index(p), total: design.pages.length, background: backgroundAt(sheet, p), modelBackground: backgroundAt(sheet, model),
    });
    nextId = made.nextId;
    const node = footerGroup(made);
    if (node && deepEqual(bare(node), bare(mine))) return [];
    return [{ op: 'delete', id: mine.id }, ...(node ? [{ op: 'insert' as const, parentId: p.root.id, node }] : [])];
  });
  return { ops, from: model.id, held };
}
/** A part without its ids, to see whether two look the same. */
const bare = (n: Node): unknown => JSON.parse(JSON.stringify(n, (k, v: unknown) => (k === 'id' ? undefined : v)));

/** What the user set by hand on a page, by the words of the part: carried over to a new drawing where the words are the same. */
export const lockedParts = (page: Page): { text: string; fields: string[]; name: string }[] =>
  [...walkNodes(page.root)].flatMap((n) => (n.locked?.length ? [{ text: own(n as Texty), fields: n.locked, name: n.name ?? n.role ?? n.id }] : []));

export const slideNumber = (design: Design, pageId: string) => `slide ${design.pages.findIndex((p) => p.id === pageId) + 1}`;
