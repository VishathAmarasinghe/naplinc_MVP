import { randomBytes } from 'node:crypto';
import { runLayoutChecks } from '@vb/checks';
import { apply, brandParts, copyPage, deepEqual, knownWords, readableOps, signedAs, stepAmong, templateLookOps, type Scope } from '@vb/ops';
import { renderPage, type RenderCtx } from '@vb/renderer';
import {
  contrastRatio, firstBrand, isFilledPage, OWN_LAYOUT, isGroundDrawing, placeAt, templateSlides, walkNodes,
  type CheckItem, type Claim, type Design, type ElementNode, type GalleryTemplate, type LogoAsset, type MeasuredNode, type Operation, type Page, type PageMeasurement, type SlideChoices, type SlideJob, type SlidePlace, type TemplatePlan, type TemplateSlidePlan, type TemplateText,
} from '@vb/schema';
import { brandKit } from '@vb/store';
import { drawProgress, keptSamples, matchSlide, samplesOf, slidesFor, templatePages, type Match, type Piece, type SlideWords, type Template, type TemplateAuthor } from '@vb/templates';
import { readSlides } from '../edit/carousel.ts';
import { madeLook } from '../look.ts';
import { serverRenderCtx } from '../renderCtx.ts';
import { hardToRead } from '../review/reading.ts';
import type { Runtime } from '../runtime.ts';
import { compose, fits, fitted, pieceId, troubles, type Composed, type Fit, type Seen } from './compose.ts';
import { readSlide, type SlideSource } from './slideWords.ts';

/**
 * A template on a carousel, worked out before anything is changed: the operations, and for every slide what did not simply
 * go into its place. No model is asked (docs/carousel-design-tools-plan.md 3.5).
 */

type Rt = Pick<Runtime, 'measurer' | 'brand'>;
type Measured = Record<string, Seen>;
const newId = (kind: 'p' | 'n') => `${kind}x${randomBytes(6).toString('hex')}`;

async function measure(rt: Rt, ctx: RenderCtx, design: Design, ids: string[]): Promise<Measured> {
  return Object.fromEntries(await Promise.all(ids.map(async (id) => {
    const m = await rt.measurer.measure(renderPage(design, id, ctx), id);
    return [id, { m, items: runLayoutChecks(design, id, m, rt.brand) }] as const;
  })));
}

// ── Slides from words ────────────────────────────────────────────────────────────────────────────────────────────

export type SlideToFill = { pageId: string; place: SlidePlace; job?: SlideJob; source: SlideSource; /** The old slide as it was. */ before?: Seen; choice?: { layout?: string; out: ReadonlySet<string> } };
export type FilledSlide = { pageId: string; made: Composed & { page: Page }; fit: Fit; problems: string[]; left: Piece[] } | { pageId: string; made: null; why: string };
export type FillArgs = {
  ctx: RenderCtx; template: Template; author: TemplateAuthor; logo?: LogoAsset | null; slides: SlideToFill[]; order: string[];
  /** The design the new slides are drawn in: with the template's colours and fonts. */
  design: Design;
  /** There is no old layout to fall back on: every slide gets one of the template's. */
  always?: boolean;
};

/** So many layouts are tried for one slide before it keeps its own. */
const TRIES = 3;
/** A layout that was used before is taken again only when it is clearly better. */
const AGAIN = 7;

const without = (p: Piece | undefined, out: ReadonlySet<string>) => (p && !out.has(pieceId(p)) ? p : undefined);
/** The words without those the user leaves out. */
export function wordsLeft(w: SlideWords, out: ReadonlySet<string>): SlideWords {
  const some = (list: Piece[]) => list.filter((p) => !out.has(pieceId(p)));
  const [head, action, source] = [without(w.head, out), without(w.action, out), without(w.source, out)];
  return {
    ...(head ? { head } : {}), ...(action ? { action } : {}), ...(source ? { source } : {}), ...(w.step ? { step: { ...w.step, said: some(w.step.said) } } : {}), labels: some(w.labels),
    units: w.units.flatMap((u) => { const both = u.title && out.has([...u.title.ids, ...u.text.ids].join('+')); const [title, text] = [without(u.title, out), without(u.text, out)]; return both || (!title && !text) ? [] : [text ? { ...(title ? { title } : {}), text } : { text: title! }]; }),
  };
}

export async function fillSlides(rt: Rt, { ctx, template, author, logo, slides, order, design, always }: FillArgs): Promise<FilledSlide[]> {
  const samples = new Map(templateSlides(template.info).map((s) => [s.id, samplesOf(template, s.id)]));
  const used = new Map<string, number>();
  // Emphasis is not the only sign of a word, so a pale accent is fine; below this it cannot be seen, as white on lime.
  const accent = contrastRatio(design.tokens.accent!, design.tokens.bg!) >= 1.8;
  type Try = { slide: SlideToFill; matches: Match[]; at: number };
  const tries = slides.map((slide): Try => {
    const words = wordsLeft(slide.source.words, slide.choice?.out ?? new Set());
    const chosen = slide.choice?.layout;
    const two = slide.job === 'comparison' && words.units.length === 2;
    const layouts = slidesFor(template, slide.place).filter((s) => (chosen ? s.id === chosen : !s.needs || (s.needs === 'sides' && two)));
    const matches = layouts.map((s) => matchSlide(s, slide.place, words, samples.get(s.id))).map((m) => ({ m, cost: m.cost + (used.get(m.slideId) ?? 0) * AGAIN })).sort((a, b) => a.cost - b.cost).map(({ m }) => m).slice(0, TRIES);
    if (matches[0]) used.set(matches[0].slideId, (used.get(matches[0].slideId) ?? 0) + 1);
    return { slide, matches, at: 0 };
  });
  const done = new Map<string, FilledSlide>();
  let open = tries;
  while (open.length) {
    const now = open.filter((t) => t.matches[t.at]);
    for (const t of open) if (!t.matches[t.at]) done.set(t.slide.pageId, { pageId: t.slide.pageId, made: null, why: 'no layout of this template has room for it' });
    const raw = await templatePages(template, now.map((t) => { const m = t.matches[t.at]!; const layout = templateSlides(template.info).find((s) => s.id === m.slideId)!; return { slideId: m.slideId, slots: [...m.placed, ...keptSamples(layout, t.slide.place, m, samples.get(m.slideId)!)] }; }), { author, logo: logo ?? null }, { ctx, brand: rt.brand });
    const made = now.map((t, i) => {
      const { slide } = t;
      // The ids say nothing yet and are the same on every slide: new ones that no other part has.
      const as = newId('p');
      const { page } = copyPage(raw[i]!, as);
      page.id = slide.pageId;
      drawProgress(page, order.indexOf(slide.pageId), order.length);
      const c = compose(page, t.matches[t.at]!, slide.source, { as, accent, picture: !slide.choice?.out.has(PICTURE) });
      const all = fits({ picture: !!c.picture, first: c.first.size > 0 });
      // The largest that fits lies between `good` and the last one known not to.
      return { t, c, all, at: 0, over: -1, good: all.length - 1, fit: all[0]!, page, bad: [] as CheckItem[] };
    });
    let busy = made;
    while (busy.length) {
      const drawn = busy.map((x) => ({ x, page: fitted(x.c, x.all[x.at]!, x.t.slide.source) }));
      const trial: Design = { ...design, pages: design.pages.map((p) => drawn.find((d) => d.page.id === p.id)?.page ?? p) };
      const seen = await measure(rt, ctx, trial, drawn.map((d) => d.page.id));
      busy = drawn.flatMap(({ x, page }) => {
        const bad = troubles(trial, page, seen[page.id]!, x.c.picture, x.t.slide.before);
        const last = x.all.length - 1;
        if (!bad.length || x.at === last) { x.page = page; x.fit = x.all[x.at]!; x.bad = bad; }
        if (!bad.length && x.at === 0) return [];
        // Right after the first try the smallest is looked at: when that does not fit either, nothing between them does.
        if (bad.length && x.at === last) return [];
        if (bad.length && x.at === 0) { x.over = 0; x.good = last; x.at = last; return [x]; }
        if (bad.length) x.over = x.at; else x.good = x.at;
        if (x.good - x.over <= 1) return [];
        x.at = Math.floor((x.good + x.over) / 2);
        return [x];
      });
    }
    // Words that grew up into the drawing of the layout: the smallest fit may still stand clear of it.
    const withPages = (pages: Page[]): Design => ({ ...design, pages: design.pages.map((p) => pages.find((x) => x.id === p.id) ?? p) });
    const onDrawing = async (list: typeof made) => coveredBy(rt, ctx, withPages(list.map((x) => x.page)), withPages(list.map((x) => ({ ...x.page, root: { ...x.page.root, children: x.page.root.children!.filter((n) => !isGroundDrawing(n)) } }))), list.map((x) => x.page.id));
    const fine = made.filter((x) => !x.bad.length);
    const covered = await onDrawing(fine);
    const small = fine.filter((x) => covered.has(x.page.id) && x.fit !== x.all.at(-1));
    for (const x of small) { x.fit = x.all.at(-1)!; x.page = fitted(x.c, x.fit, x.t.slide.source); }
    const still = small.length ? await onDrawing(small) : new Set<string>();
    for (const x of fine) if (covered.has(x.page.id) && (still.has(x.page.id) || !small.includes(x))) x.bad = [{ check: 'contrast', severity: 'error', pageId: x.page.id, nodeId: x.page.root.id, nodeName: 'Page', message: 'Words lie on the drawing of the layout and are hard to read there' }];
    const again: Try[] = [];
    for (const x of made) {
      const { slide, matches, at } = x.t;
      // What the user chose stays, and is told what is wrong with it.
      if (x.bad.length && !slide.choice?.layout && (at + 1 < matches.length || !always)) { again.push({ ...x.t, at: at + 1 }); continue; }
      done.set(slide.pageId, { pageId: slide.pageId, made: { ...x.c, page: x.page }, fit: x.fit, problems: [...new Set(x.bad.map((b) => b.message))], left: matches[at]!.left });
    }
    open = again;
  }
  return slides.map((s) => done.get(s.pageId)!);
}

export const PICTURE = 'picture';
const said = (p: Piece) => p.text.replace(/\s*\n\s*/g, ' ');
/** Everything about a new slide that the user should know, and can decide. */
export function toldTexts(slide: SlideToFill, filled: Extract<FilledSlide, { made: Composed }>): TemplateText[] {
  const { made, fit } = filled;
  const out = slide.choice?.out ?? new Set<string>();
  const extra = new Set(made.extra);
  const all = piecesOf(slide.source.words);
  const told = [
    ...[...made.where].flatMap(([node, pieces]) => pieces.filter((p) => !out.has(pieceId(p))).flatMap((p): TemplateText[] => (extra.has(p) ? [{ id: pieceId(p), text: said(p), state: 'extra' }] : made.first.has(node) && fit.first < 1 ? [{ id: pieceId(p), text: said(p), state: 'smaller' }] : []))),
    ...all.filter((p) => out.has(pieceId(p))).map((p): TemplateText => ({ id: pieceId(p), text: said(p), state: 'out' })),
    ...(slide.source.picture && (out.has(PICTURE) || fit.picture < 0.85) ? [{ id: PICTURE, text: 'The picture', state: out.has(PICTURE) ? 'out' as const : 'smaller' as const, picture: true as const }] : []),
  ];
  // A title over several boxes is one text.
  return told.filter((t, i) => told.findIndex((x) => x.id === t.id) === i);
}
const piecesOf = (w: SlideWords): Piece[] => [w.head, ...w.labels, ...(w.step?.said ?? []), ...w.units.flatMap((u) => [u.title, u.text]), w.action, w.source].filter((p): p is Piece => !!p);

// ── On a carousel ────────────────────────────────────────────────────────────────────────────────────────────────

export type PlanInput = { template: Template; look: GalleryTemplate['look']; take: 'look' | 'slides'; scope?: Scope; choices?: SlideChoices; /** Layouts whose drawings show amounts: a slide made from one keeps it. */ dataLayout: (slug: string, slideId: string) => Promise<boolean> };

/** Whose carousel it is: the name on its slides, or the one it was made with. */
async function authorOf(rt: Runtime, projectId: string, design: Design): Promise<{ author: TemplateAuthor; logo: LogoAsset | null; brand: Set<string>; photo: Set<string> }> {
  const [made, own] = await Promise.all([madeLook(rt.store, projectId), brandKit(rt.store, firstBrand(rt.brand)).read()]);
  const drawnWith = { name: made?.name ?? rt.brand.name, handle: made?.handle ?? (made?.name === undefined ? rt.brand.handle : '') };
  const parts = brandParts(design, knownWords(own, [drawnWith]));
  return { author: signedAs(design) ?? drawnWith, logo: made?.logo ?? null, brand: new Set(parts.map((p) => p.id)), photo: new Set(parts.filter((p) => p.kind === 'photo' && !p.hidden).map((p) => p.pageId)) };
}

const about = (o: Operation): string[] => [('pageId' in o ? o.pageId : ''), ('id' in o ? o.id : ''), ('parentId' in o ? o.parentId : '')].filter(Boolean) as string[];

export async function planTemplate(rt: Runtime, projectId: string, design: Design, input: PlanInput): Promise<TemplatePlan> {
  const { template, look, take, choices = {} } = input;
  const scope = input.scope ?? 'all';
  const ctx = await serverRenderCtx(rt, projectId, 'export');
  const pages = design.pages.filter((p) => scope === 'all' || p.id === scope.pageId);
  const order = design.pages.map((p) => p.id);
  // Fixed codes that are colours of the palette become its colours first, or a drawing would keep the old ones.
  const connected = apply(design, [{ op: 'connect' }], { author: 'user' }).design;
  const before = await measure(rt, ctx, design, pages.map((p) => p.id));
  const on = (d: Design, ops: Operation[]): Design => (ops.length ? apply(d, ops, { author: 'user' }).design : d);
  // The look with the drawings behind the slides and without them; both are worked on several times below.
  const lookOps = (plain: ReadonlySet<string>) => templateLookOps(design, look, scope, { newId: () => newId('n'), plain });
  const [drawnOps, bareOps] = [lookOps(new Set()), lookOps(new Set(order))];
  const [drawn, bare] = [on(design, drawnOps), on(design, bareOps)];

  // The slides that get a layout of the template.
  const filled = new Map<string, Extract<FilledSlide, { made: Composed }>>();
  const why = new Map<string, string>();
  const fill: SlideToFill[] = [];
  const dropped = new Map<string, number>();
  let photo = new Set<string>();
  if (take === 'slides') {
    const [who, saved] = await Promise.all([authorOf(rt, projectId, design), readSlides(rt, projectId)]);
    photo = who.photo;
    for (const page of pages) {
      const index = order.indexOf(page.id);
      const job = saved[page.id]?.slide.job;
      const choice = choices[page.id];
      const place = placeAt(index, order.length);
      if (choice?.layout === OWN_LAYOUT) { why.set(page.id, 'you chose its own layout'); continue; }
      const from = isFilledPage(page) ? / ([\w-]+)\/([\w-]+)$/.exec(page.root.name!) : null;
      if (from && await input.dataLayout(from[1]!, from[2]!)) { why.set(page.id, 'its drawing shows amounts'); continue; }
      const source = readSlide(connected.pages[index]!, before[page.id]!.m, { filled: isFilledPage(page), index, total: order.length, place, step: stepAmong(order, (id) => saved[id]?.slide.job === 'step', page.id), brand: who.brand });
      if (source.whole) { why.set(page.id, source.whole); continue; }
      const layout = slidesFor(template, place).find((s) => s.id === choice?.layout && s.needs !== 'data')?.id;
      dropped.set(page.id, source.dropped);
      fill.push({ pageId: page.id, place, source, before: before[page.id]!, ...(job ? { job } : {}), ...(choice ? { choice: { ...(layout ? { layout } : {}), out: new Set(choice.out ?? []) } } : {}) });
    }
    if (fill.length) for (const f of await fillSlides(rt, { ctx, template, author: who.author, logo: who.logo, slides: fill, order, design: drawn })) { if (f.made) filled.set(f.pageId, f); else why.set(f.pageId, f.why); }
  }

  // The others take only the look. A drawing behind the words goes where they stay readable.
  const own = pages.filter((p) => !filled.has(p.id));
  const plain = await coveredBy(rt, ctx, drawn, bare, own.map((p) => p.id));
  const ofFilled = new Set([...filled.keys()].flatMap((id) => { const p = design.pages.find((x) => x.id === id)!; return [id, ...[...walkNodes(p.root)].map((n) => n.id)]; }));
  const plainRoots = new Set(pages.filter((p) => plain.has(p.id)).map((p) => p.root.id));
  let ops = drawnOps.filter((o) => !(o.op === 'insert' && plainRoots.has(o.parentId)) && !about(o).some((id) => ofFilled.has(id)));
  const looked: Design = { ...drawn, pages: drawn.pages.map((p, i) => (plain.has(p.id) ? bare.pages[i]! : p)) };
  const readable = await readAgain(rt, ctx, design, looked, own.map((p) => p.id));
  const { ops: sizes, left } = await keepFitting(rt, ctx, on(looked, readable), before, own.map((p) => p.id));
  ops = [...ops, ...readable, ...sizes];

  const claims: Claim[] = design.claims.filter((c) => !ofFilled.has(c.nodeId));
  for (const page of pages) {
    const f = filled.get(page.id);
    if (!f) continue;
    ops.push(...pageOps(page, f.made.page));
    claims.push(...movedClaims(design, f.made));
  }
  // Words in a picture from the old slide keep their colour, which may not read on the new ground.
  const inPicture = new Set([...filled.values()].flatMap(({ made }) => [...walkNodes(made.page.root)].filter((n) => n.id === made.picture).flatMap((n) => [...walkNodes(n)].map((x) => x.id))));
  ops.push(...(await readAgain(rt, ctx, design, { ...drawn, pages: drawn.pages.map((p) => filled.get(p.id)?.made.page ?? p) }, [...filled.keys()])).filter((o) => 'id' in o && inPicture.has(o.id)));
  if (!deepEqual(claims, design.claims)) ops.push({ op: 'setClaims', claims });

  const slides = pages.map((page): TemplateSlidePlan => {
    const f = filled.get(page.id);
    const slide = fill.find((s) => s.pageId === page.id);
    const place = placeAt(order.indexOf(page.id), order.length);
    return {
      pageId: page.id, layout: f?.made.layout ?? null, ...(f || take === 'look' ? {} : { why: why.get(page.id)! }),
      layouts: take === 'look' ? [] : slidesFor(template, place).filter((s) => s.needs !== 'data').map((s) => ({ id: s.id, use: s.use })),
      texts: f && slide ? toldTexts(slide, f) : [],
      problems: f ? f.problems : left.get(page.id) ?? [],
      notes: [
        ...(!f && plain.has(page.id) ? [`The drawing behind the slide is left out: words on it would be hard to read.`] : []),
        ...(f && dropped.get(page.id) ? [`${dropped.get(page.id) === 1 ? 'One small drawing' : `${dropped.get(page.id)} small drawings`} of the old layout ${dropped.get(page.id) === 1 ? 'is' : 'are'} not on the new one.`] : []),
        ...(f && photo.has(page.id) ? ['Your photo is not on the new layout. “Put my brand on it” under Brand adds it.'] : []),
      ],
    };
  });
  return { version: design.version, ops, slides };
}

/** The slide drawn anew. Its id, its job and its place stay. */
function pageOps(was: Page, page: Page): Operation[] {
  return [
    ...(was.tokens ? [{ op: 'setPage' as const, pageId: was.id, tokens: null }] : []),
    ...(was.fonts ? [{ op: 'setPage' as const, pageId: was.id, fonts: null }] : []),
    ...(deepEqual(was.background, page.background) ? [] : [{ op: 'setBackground' as const, pageId: was.id, layers: page.background }]),
    { op: 'replace', id: was.root.id, node: page.root },
  ];
}

/** What a text was proved with goes with it to its new place. */
function movedClaims(design: Design, made: Composed): Claim[] {
  const moved = [...made.where].flatMap(([nodeId, pieces]) => {
    const from = new Set(pieces.flatMap((p) => p.ids.map((id) => id.split('#')[0]!)));
    return design.claims.filter((c) => from.has(c.nodeId)).map((c): Claim => ({ ...c, nodeId }));
  });
  // Parts of a picture, and parts over several slides, are the same ones as before.
  const same = new Set([...walkNodes(made.page.root)].map((n) => n.id));
  return [...moved, ...design.claims.filter((c) => same.has(c.nodeId))].filter((c, i, all) => all.findIndex((x) => deepEqual(x, c)) === i);
}

/** Slides on which the drawing behind the words makes some of them hard to read that are not without it. */
async function coveredBy(rt: Rt, ctx: RenderCtx, withDrawing: Design, without: Design, ids: string[]): Promise<Set<string>> {
  const parts = (d: Design, id: string) => d.pages.find((p) => p.id === id)!.root.children?.length ?? 0;
  const drawn = ids.filter((id) => parts(withDrawing, id) !== parts(without, id));
  if (!drawn.length) return new Set();
  const hard = await hardToRead(rt, ctx, withDrawing, drawn);
  const pages = [...new Set(hard.map((h) => h.pageId))];
  if (!pages.length) return new Set();
  const still = new Set((await hardToRead(rt, ctx, without, pages)).map((h) => h.nodeId));
  return new Set(hard.filter((h) => !still.has(h.nodeId)).map((h) => h.pageId));
}

/** Words that could be read before and cannot in the new colours, as on a slide that was dark among light ones, get a colour that reads. */
async function readAgain(rt: Rt, ctx: RenderCtx, was: Design, now: Design, ids: string[]): Promise<Operation[]> {
  const hard = ids.length ? await hardToRead(rt, ctx, now, ids) : [];
  if (!hard.length) return [];
  const before = new Set((await hardToRead(rt, ctx, was, [...new Set(hard.map((h) => h.pageId))])).map((h) => h.nodeId));
  return readableOps(now, hard.filter((h) => !before.has(h.nodeId)));
}

// ── Slides that keep their layout ────────────────────────────────────────────────────────────────────────────────

const LEAST_KEPT = 0.72;
const ROUNDS = 7;
/** Other fonts take other room: words that now run into something get a little smaller. What is still wrong is said. */
async function keepFitting(rt: Rt, ctx: RenderCtx, design: Design, before: Measured, ids: string[]): Promise<{ ops: Operation[]; left: Map<string, string[]> }> {
  const sizes = new Map<string, { page: string; from: number; by: number }>();
  const opsNow = () => [...sizes].map(([id, { from, by }]): Operation => ({ op: 'set', id, path: 'style.font-size', value: `${Math.round(from * by)}px` }));
  const left = new Map<string, string[]>();
  let open = ids;
  for (let round = 0; open.length && round < ROUNDS; round++) {
    const trial = apply(design, opsNow(), { author: 'user' }).design;
    const now = await measure(rt, ctx, trial, open);
    open = open.filter((id) => {
      const page = trial.pages.find((p) => p.id === id)!;
      const { m } = now[id]!;
      const known = new Map(before[id]!.items.map((i) => [`${i.check} ${i.nodeId}`, i.measured?.px ?? 0]));
      const bad = troubles(trial, page, now[id]!, null, before[id], true).filter((i) => (known.get(`${i.check} ${i.nodeId}`) ?? -1) + 2 < (i.measured?.px ?? 0) || !known.has(`${i.check} ${i.nodeId}`));
      if (!bad.length) { left.delete(id); return false; }
      left.set(id, [...new Set(bad.map((i) => i.message))]);
      const old = new Map(before[id]!.m.nodes.map((n) => [n.id, n]));
      let changed = false;
      for (const n of involved(m, bad.map((b) => b.nodeId).filter((x): x is string => !!x))) {
        // Its locks as the user left them: a size set in the trial is locked there already.
        const node = [...walkNodes(design.pages.find((p) => p.id === id)!.root)].find((x) => x.id === n.id) as ElementNode | undefined;
        // Once smaller it goes on, until the problem is gone; and what now takes more lines has grown also in a box of a fixed size.
        const grown = sizes.has(n.id) || (n.lines ?? 0) > (old.get(n.id)?.lines ?? 0) || n.box.h > (old.get(n.id)?.box.h ?? 0) + 1 || n.box.w > (old.get(n.id)?.box.w ?? 0) + 1 || n.clipped.x > 0 || n.clipped.y > 0;
        if (!node || !grown || !n.fontSizePx || node.locked?.includes('style.font-size')) continue;
        const { from, by } = sizes.get(n.id) ?? { from: n.fontSizePx, by: 1 };
        if (by * 0.94 < LEAST_KEPT) continue;
        sizes.set(n.id, { page: id, from, by: by * 0.94 });
        changed = true;
      }
      return changed;
    });
  }
  // The last sizes were set after the last look.
  if (open.length) {
    const trial = apply(design, opsNow(), { author: 'user' }).design;
    const now = await measure(rt, ctx, trial, open);
    for (const id of open) {
      const known = new Set(before[id]!.items.map((i) => `${i.check} ${i.nodeId}`));
      const bad = troubles(trial, trial.pages.find((p) => p.id === id)!, now[id]!, null, before[id], true).filter((i) => !known.has(`${i.check} ${i.nodeId}`));
      if (bad.length) left.set(id, [...new Set(bad.map((i) => i.message))]); else left.delete(id);
    }
  }
  return { ops: opsNow(), left };
}

/** The texts a problem is about: the named part, the words in it, and the words it runs into. */
function involved(m: PageMeasurement, ids: string[]): MeasuredNode[] {
  const all = new Set(ids);
  const byId = new Map(m.nodes.map((n) => [n.id, n]));
  const inside = (n: MeasuredNode): boolean => { for (let at: MeasuredNode | undefined = n; at; at = at.parentId ? byId.get(at.parentId) : undefined) if (all.has(at.id)) return true; return false; };
  const texts = m.nodes.filter((n) => n.kind === 'text' && !n.inSvg && !n.decoration);
  const named = texts.filter(inside);
  const meets = (a: MeasuredNode, b: MeasuredNode) => a.box.x < b.box.x + b.box.w && b.box.x < a.box.x + a.box.w && a.box.y < b.box.y + b.box.h && b.box.y < a.box.y + a.box.h;
  return texts.filter((t) => named.includes(t) || named.some((n) => n !== t && meets(n, t)));
}
