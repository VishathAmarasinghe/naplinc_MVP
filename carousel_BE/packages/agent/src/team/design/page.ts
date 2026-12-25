import { applyStyleSheet } from '@vb/checks';
import { cropPng } from '@vb/measure/node';
import { findNode } from '@vb/ops';
import { CLOSING_LAYOUT, COVER_LAYOUT, DesignSchema, LAYOUT_PLAN_MAX_CHARS, TEAM_FILL_MAX_GAP, TEAM_LIMITS, walkNodes, type CheckReport, type Design, type DesignDraft, type DrawPageArgs, type LostItem, type PageMeasurement, type StyleSheet } from '@vb/schema';
import type { BranchState } from '../../graph/types.ts';
import { designHash } from '../../graph/designHash.ts';
import { checkNodeV1 } from '../../nodes/check.ts';
import { foreignName } from '../../look.ts';
import { claimTexts } from '../../nodes/claimTexts.ts';
import { convertNode } from '../../nodes/convert.ts';
import { measureDesign } from '../../renderCtx.ts';
import { outlineDesign, partLabel } from '../../tools/outline.ts';
import type { ToolAnswer } from '../loop.ts';
import type { ImageRef } from '../history.ts';
import { draftHtml, layoutPlanText, present } from './draftPage.ts';
import { footerPartIds, logoHow, missingSource, photoHow, modelFooterProblem, pageCopy, releaseFooterName, stampFooter } from './footer.ts';
import { claimsOf, isWordLine, judgePage, markSources, notOnPage, spaceLines, type Judgement } from './gate.ts';
import { characterOf, liftSignature } from './templates.ts';
import { stampRunning } from './running.ts';
import { cleanGoals, goalsOf, lookFirst, withOutcome, type Intent } from './progress.ts';
import { conceptOf, currentOf, forSlide, lookSlides, sheetOf, type DesignCtx, type DesignWork, type PageVersion, type SlideCtx } from './state.ts';

/**
 * The one path of every change (visual-builder/docs/two-agent-plan.md, phase 2): a slide becomes a design, takes the style
 * sheet and the footer all slides share, is checked, compared with its approved words, photographed and saved as a version.
 * A version is a folder of files; the state only keeps its number and what is wrong with it.
 */

const INFO_MAX = 12;
const LOST_MAX = 10;
/** A close-up shows the part with a little of what is around it; a part that fills most of the page needs none. */
const CLOSE_UP = { pad: 24, maxShare: 0.5 } as const;

/** Ids of a slide's parts start here, so slides made apart from each other can be put into one design. */
const IDS_PER_SLIDE = 10_000;
const CHANGED_MAX = 8;

/** Slides are numbered in paths: their ids are the content agent's own words. */
export const versionDir = (conceptId: string, index: number, n: number) => `concepts/${conceptId}/slides/${index + 1}/versions/${n}`;
const dirOf = (ctx: SlideCtx, conceptId: string, n: number) => versionDir(conceptId, ctx.slide.index, n);
export const pictureOf = (ctx: SlideCtx, conceptId: string, n: number): ImageRef => ({ file: `${dirOf(ctx, conceptId, n)}/page.png`, detail: 'high', caption: `${ctx.slide.id}, version ${n}` });

async function readJson<T>(ctx: DesignCtx, file: string): Promise<T> {
  const buf = await ctx.rt.store.readProjectFile(ctx.s.projectId, file);
  if (!buf) throw new Error(`${file} is missing`);
  return JSON.parse(buf.toString('utf8')) as T;
}
export const loadDesign = (ctx: SlideCtx, conceptId: string, n: number): Promise<Design> => readJson(ctx, `${dirOf(ctx, conceptId, n)}/design.json`);
export const loadReport = (ctx: SlideCtx, conceptId: string, n: number): Promise<CheckReport> => readJson(ctx, `${dirOf(ctx, conceptId, n)}/checks.json`);

const branchOf = (w: DesignWork, over: Partial<BranchState>): BranchState => ({
  conceptId: w.conceptId!, concept: conceptOf(w), lost: [], reports: [], status: 'running', roundTrip: [], ...over,
});

/**
 * The design with its source lines marked and the facts behind its words as its claims.
 */
function withClaims(ctx: SlideCtx, drawn: Design): Design {
  const copy = pageCopy(ctx);
  const design = markSources(drawn, copy);
  const next: Design = { ...design, claims: claimsOf(design, copy).claims };
  const ok = DesignSchema.safeParse(next);
  if (!ok.success) throw new Error(`the page is not a valid design: ${ok.error.issues[0]!.path.join('.')}: ${ok.error.issues[0]!.message}`);
  return next;
}

const isModel = (ctx: SlideCtx) => ctx.slide.id === lookSlides(ctx.s)[1];
const backgroundOf = (sheet: StyleSheet, name: string) => sheet.backgrounds.find((b) => b.name === name) ?? sheet.backgrounds[0]!;

/** The footer of the first content slide, copied onto another one; the cover and the closing have their own. */
export async function withSharedFooter(ctx: SlideCtx, w: DesignWork, design: Design, background: string): Promise<Design> {
  if (ctx.slide.role !== 'content' || isModel(ctx)) return design;
  const model = currentOf(w, lookSlides(ctx.s)[1]);
  if (!model) return design;
  const at = forSlide(ctx, model.slideId);
  const sheet = sheetOf(w);
  return stampFooter(design, { design: await loadDesign(at, w.conceptId!, model.n), index: at.slide.index }, {
    index: ctx.slide.index, total: ctx.slide.total, background: backgroundOf(sheet, background), modelBackground: backgroundOf(sheet, model.background),
  });
}

/** The user's logo is on the cover, or the look is not theirs. Other slides show it in the footer when the look has room there. */
function missingLogo(ctx: SlideCtx, design: Design): string | null {
  const { logo } = ctx.rt;
  if (!logo || ctx.slide.role !== 'cover') return null;
  return [...walkNodes(design.pages[0]!.root)].some((n) => 'type' in n && n.type === 'image' && n.asset === logo.asset) ? null
    : `The user's logo is not on the cover: ${logoHow(logo)}`;
}

/** The user's photo stands beside their name on the closing slide: that is where a reader meets who wrote it. */
function missingPhoto(ctx: SlideCtx, design: Design): string | null {
  const { photo } = ctx.rt;
  if (!photo || ctx.slide.role !== 'closing') return null;
  return [...walkNodes(design.pages[0]!.root)].some((n) => 'type' in n && n.type === 'image' && n.asset === photo.asset) ? null
    : `The user's photo is not on the closing: ${photoHow(photo)}`;
}

/** Texts that name the brand the templates were written for, in a carousel of somebody else. */
function foreignNames(ctx: SlideCtx, design: Design): string[] {
  const { copy } = ctx.s;
  const approved = [copy.headline, ...copy.headlineOptions, ...copy.texts].map((t) => t.text).join(' ') + (copy.callToAction ?? '');
  return claimTexts(design).flatMap((t) => foreignName(ctx.rt, t.text, approved) ?? []);
}

/** What blocks the slide and what the designer is told: the gate, against the approved words, the footer words and the sheet. */
function judge(ctx: SlideCtx, w: DesignWork, design: Design, report: CheckReport): Judgement {
  const j = judgePage(design, report, pageCopy(ctx), ctx.slide);
  const more = [missingSource(ctx, design), isModel(ctx) ? modelFooterProblem(design, sheetOf(w).footer) : null, missingLogo(ctx, design), missingPhoto(ctx, design), ...foreignNames(ctx, design)].flatMap((x) => x ?? []);
  return { ...j, blocked: [...j.blocked, ...more], added: j.added };
}

/** The versions with what blocks them now: words that changed since a slide was drawn may no longer be the ones on it. */
export async function judgedAgain(ctx: DesignCtx, w: DesignWork): Promise<PageVersion[]> {
  const now = new Map((await Promise.all(w.slides.map(async (id) => {
    const v = currentOf(w, id);
    if (!v) return null;
    const at = forSlide(ctx, id);
    const [design, report] = await Promise.all([loadDesign(at, w.conceptId!, v.n), loadReport(at, w.conceptId!, v.n)]);
    const j = judge(at, w, design, report);
    return [v, { ...v, blocked: j.blocked, added: j.added }] as const;
  }))).flatMap((x) => (x ? [x] : [])));
  return w.versions.map((v) => now.get(v) ?? v);
}

const FLAT = 'The background is one flat colour and nothing lies behind the content. Fine when it is a choice: say why in your review. Otherwise give it depth (see Backgrounds).';
/** Only solid layers, and no part with the role decoration. */
function flatBackground(design: Design): boolean {
  const page = design.pages[0]!;
  return page.background.every((l) => l.type === 'solid') && ![...walkNodes(page.root)].some((n) => n.role === 'decoration');
}

/** Where the designer turns when the words are the problem: the content agent, while conversations are left (plan A4). */
export function askForWords(w: Pick<DesignWork, 'exchanges' | 'stage'>): string {
  if (w.stage === 'slide') return 'The words are the content agent\'s and fixed while the slides are drawn at the same time: leave out an optional text or change the layout. What is still wrong with them goes into your review; the final review can ask for other words.';
  if (w.exchanges >= TEAM_LIMITS.exchanges) return '';
  return 'The words are the content agent\'s. If the slide needs a text that is not approved (a caption, a heading for a group, a shorter line), do not make one up: ask the content agent with message_content, saying what the text is for and how much room it has. It can save new words for this draft.';
}

const section = (title: string, lines: string[]) => (lines.length ? `${title}\n${lines.map((l) => `- ${l}`).join('\n')}` : '');
const lostLine = (l: LostItem) => `${l.what} at ${l.where}: ${l.reason}`;

/** What the designer reads about a version, beside its picture. */
function describe(v: PageVersion, goals: string[], j: Pick<Judgement, 'info'>, w: DesignWork, design: Design, m: PageMeasurement | undefined, fresh: LostItem[], keep: string | null, changed: string[] = []): string {
  const boxes = new Map((m?.nodes ?? []).filter((n) => !n.itemId).map((n) => [n.id, n.box]));
  const at = (id: string) => { const b = boxes.get(id); return b ? ` · x ${Math.round(b.x)}–${Math.round(b.x + b.w)}, y ${Math.round(b.y)}–${Math.round(b.y + b.h)}` : null; };
  const more = (xs: string[], max: number) => (xs.length > max ? [...xs.slice(0, max), `and ${xs.length - max} more`] : xs);
  return [
    `This is ${v.slideId}, version ${v.n}. Look at the picture before you read on.`,
    lookFirst(v, goals, keep),
    v.blocked.length ? section('Blocked: it cannot be submitted until these are solved.', v.blocked) : 'Nothing blocks it.',
    v.blocked.some(isWordLine) ? askForWords(w) : '',
    section('Measured, for your judgement (not blocked):', more([...(flatBackground(design) ? [FLAT] : []), ...j.info], INFO_MAX)),
    section('Set by code from the style sheet:', more(changed, CHANGED_MAX)),
    section('Removed or changed when your HTML was converted:', more(fresh.map(lostLine), LOST_MAX)),
    v.added.length ? `Labels of your own on the page: ${v.added.map((a) => `"${a}"`).join(', ')}.` : '',
    `Parts (id, role, name, size, place), for edit_page:\n${outlineDesign(design, at)}`,
  ].filter(Boolean).join('\n\n');
}

/** Checks, photographs and saves one version, and says how it went. `closeUp`: a part that was drawn new. */
async function saveVersion(ctx: SlideCtx, w: DesignWork, made: {
  by: PageVersion['by']; layout: string; background: string; review: string; from: number | null; design: Design; lost: LostItem[]; fresh: LostItem[]; overLimit?: boolean; roundTrip?: BranchState['roundTrip']; draft?: DesignDraft; closeUp?: string; note?: string; intent: Intent;
}): Promise<{ version: PageVersion; answer: ToolAnswer<DesignWork> }> {
  const { rt, s } = ctx;
  const conceptId = w.conceptId!;
  const sheet = sheetOf(w);
  const n = w.versions.filter((v) => v.slideId === ctx.slide.id).length + 1;
  const dir = dirOf(ctx, conceptId, n);
  const styled = applyStyleSheet(releaseFooterName(made.design), sheet);
  const design = withClaims(ctx, stampRunning(await withSharedFooter(ctx, w, styled.design, made.background), sheet, ctx.slide));
  const pageId = design.pages[0]!.id;
  const report = await checkNodeV1(rt, branchOf(w, { design, lost: made.lost, roundTrip: made.roundTrip ?? [], ...(made.overLimit ? { overLimit: true } : {}) }), s, 'generation', {
    pixels: true, fill: { maxGap: TEAM_FILL_MAX_GAP, balanced: true }, sheet,
  });
  const j = judge(ctx, w, design, report);
  const { html, m } = (await measureDesign(rt, s.projectId, design, [pageId]))[pageId]!;
  const png = await rt.measurer.screenshot(html);
  const write = (file: string, data: string | Buffer) => rt.store.writeProjectFile(s.projectId, `${dir}/${file}`, data);
  await write('design.json', JSON.stringify(design, null, 2));
  await write('checks.json', JSON.stringify({ ...report, passed: !j.blocked.length }, null, 2));
  await write('page.png', png);
  if (made.draft) {
    await write('page.html', draftHtml(made.draft.pages));
    await write('layout-plan.md', layoutPlanText(made.draft.pages));
  }
  const version: PageVersion = { slideId: ctx.slide.id, n, layout: made.layout, background: made.background, by: made.by, from: made.from, review: made.review.trim(), blocked: j.blocked, gap: j.gap, added: j.added, lost: made.lost, expect: made.intent.expect.trim(), ...(cleanGoals(made.intent.goals).length ? { goals: cleanGoals(made.intent.goals) } : {}) };
  const versions = [...withOutcome(w, ctx.slide.id, made.intent.outcome), version];
  const images: ImageRef[] = [];
  const box = made.closeUp ? m.nodes.find((x) => x.id === made.closeUp && !x.itemId)?.box : undefined;
  if (box && box.w * box.h < CLOSE_UP.maxShare * m.w * m.h) {
    const { pad } = CLOSE_UP;
    const crop = cropPng(png, { x: box.x - pad, y: box.y - pad, w: box.w + 2 * pad, h: box.h + 2 * pad });
    if (crop) {
      await write('close-up.png', crop);
      images.push({ file: `${dir}/close-up.png`, detail: 'high', caption: `the new drawing in ${ctx.slide.id}, version ${n}, close up` });
    }
  }
  images.push(pictureOf(ctx, conceptId, n));
  ctx.emit({ type: 'draft_updated', branch: conceptId, version: n, thumbnail: `/files/projects/${s.projectId}/${dir}/page.png?v=${designHash(design).slice(0, 12)}`, blocked: j.blocked.length });
  return {
    version,
    answer: {
      text: [made.note ?? '', describe(version, goalsOf({ versions }, ctx.slide.id), j, w, design, m, made.fresh, await characterOf(ctx, sheet), styled.changed)].filter(Boolean).join('\n\n'), images,
      patch: { versions, current: { ...w.current, [ctx.slide.id]: n }, gapAsked: w.gapAsked.filter((x) => x !== ctx.slide.id) },
    },
  };
}

/** The layout names a slide may use: its own kind, or the ones of the sheet. */
const layoutsFor = (ctx: SlideCtx, sheet: StyleSheet): string[] => (ctx.slide.role === 'cover' ? [COVER_LAYOUT] : ctx.slide.role === 'closing' ? [CLOSING_LAYOUT] : sheet.layouts.map((l) => l.name));

/** The slide as a draft for the converter: on a background of the sheet, with ids no other slide has. */
function draftOf(ctx: SlideCtx, w: DesignWork, at: { html: string; layoutPlan: string; background: string }): DesignDraft {
  const sheet = sheetOf(w);
  const plan = at.layoutPlan.trim().slice(0, LAYOUT_PLAN_MAX_CHARS);
  return {
    conceptId: w.conceptId!, approach: 'free', theme: sheet.theme, tokens: sheet.tokens as DesignDraft['tokens'], usedFactIds: [], round: 0,
    pages: [{ id: `p${ctx.slide.index + 1}`, html: at.html, background: backgroundOf(sheet, at.background).layers, ...(plan ? { layoutPlan: plan } : {}) }],
    pagePlan: [{ role: ctx.slide.role, message: ctx.s.copy.coreMessage || ctx.slide.id }],
  };
}

/** A whole slide from HTML. A slide that cannot be converted is an answer, not the end of the draft. */
export async function drawVersion(base: DesignCtx, w: DesignWork, args: DrawPageArgs, by: PageVersion['by'] = 'draw', opts: { /** The page is a slide of the template that leads the look. */ filled?: boolean } = {}): Promise<ToolAnswer<DesignWork>> {
  const ctx = forSlide(base, args.slideId);
  const { rt, s } = ctx;
  const sheet = sheetOf(w);
  if (!present(args.html)) return { text: 'Not drawn: html is empty. Send the whole slide.' };
  const layout = args.layout.trim().toLowerCase();
  const layouts = layoutsFor(ctx, sheet);
  if (!layouts.includes(layout)) return { text: `Not drawn: "${args.layout}" is no layout for ${args.slideId}. Use ${layouts.map((l) => `"${l}"`).join(', ')}. This did not count as a draw.` };
  if (!sheet.backgrounds.some((b) => b.name === args.background)) return { text: `Not drawn: the style sheet has no background ${args.background}. Use ${sheet.backgrounds.map((b) => b.name).join(' or ')}. This did not count as a draw.` };
  const draft = draftOf(ctx, w, args);
  const converted = { ...branchOf(w, { draft }), ...(await convertNode(rt, s, branchOf(w, { draft }), {}, { footer: false, sheet, firstId: ctx.slide.index * IDS_PER_SLIDE + 1 })) };
  // A slide of which nothing is left would only cost a draw.
  const empty = converted.design && !claimTexts(converted.design).length;
  if (!converted.design || empty) return { text: `Not drawn: ${empty ? `the slide has no words after conversion (${converted.lost.slice(0, LOST_MAX).map(lostLine).join('; ') || 'no text element was found'})` : converted.reason ?? 'the slide could not be converted'}. ${currentOf(w, args.slideId) ? `${args.slideId} is still at version ${currentOf(w, args.slideId)!.n}. ` : ''}Correct the HTML and send the whole slide again. This did not count as a draw.` };
  const { answer } = await saveVersion(ctx, w, {
    by, layout, background: args.background, review: args.review, intent: args, from: null, design: opts.filled && ctx.slide.role === 'content' ? await liftSignature(ctx, converted.design) : converted.design, lost: converted.lost, fresh: converted.lost, roundTrip: converted.roundTrip, draft, ...(converted.overLimit ? { overLimit: true } : {}),
  });
  return { ...answer, patch: { ...answer.patch, draws: w.draws + 1 } };
}

/** The current version of a slide after an edit. */
export async function editVersion(ctx: SlideCtx, w: DesignWork, edit: { review: string; intent: Intent; design: Design; lost: LostItem[]; closeUp?: string; note: string }): Promise<ToolAnswer<DesignWork>> {
  const from = currentOf(w, ctx.slide.id)!;
  return (await saveVersion(ctx, w, { by: 'edit', layout: from.layout, background: from.background, review: edit.review, intent: edit.intent, from: from.n, design: edit.design, lost: [...from.lost, ...edit.lost], fresh: edit.lost, note: edit.note, ...(edit.closeUp ? { closeUp: edit.closeUp } : {}) })).answer;
}

/** Ids of parts the designer cannot change on this slide: the footer copied from the first content slide. */
export const sharedParts = (ctx: SlideCtx, design: Design): Set<string> => (ctx.slide.role === 'content' && !isModel(ctx) ? footerPartIds(design) : new Set());

/** An earlier version as it was: its design, its picture and what was wrong with it. */
export async function showVersion(ctx: SlideCtx, w: DesignWork, v: PageVersion): Promise<ToolAnswer<DesignWork>> {
  const conceptId = w.conceptId!;
  const design = await loadDesign(ctx, conceptId, v.n);
  const j = judge(ctx, w, design, await loadReport(ctx, conceptId, v.n));
  const pageId = design.pages[0]!.id;
  const m = (await measureDesign(ctx.rt, ctx.s.projectId, design, [pageId]))[pageId]!.m;
  const now = { ...v, blocked: j.blocked };
  return { text: describe({ ...now, expect: '' }, goalsOf(w, v.slideId), j, w, design, m, [], await characterOf(ctx, sheetOf(w))), images: [pictureOf(ctx, conceptId, v.n)], patch: { versions: w.versions.map((x) => (x === v ? now : x)), current: { ...w.current, [v.slideId]: v.n }, gapAsked: w.gapAsked.filter((x) => x !== v.slideId) } };
}

/** One part of the page as the content agent reads it: what it is and the words in it. */
function partForContent(design: Design, id: string): string | null {
  const hit = findNode(design, id);
  if (!hit) return null;
  const texts = [...walkNodes(hit.node)].flatMap((n) => {
    const runs = (n as { runs?: { text: string }[] }).runs;
    const t = Array.isArray(runs) ? runs.map((r) => r.text).join('').replace(/\s+/g, ' ').trim() : '';
    return t ? [`"${t}"`] : [];
  });
  return `- ${id} "${partLabel(hit.node, id)}"${hit.node.role ? `, ${hit.node.role}` : ''}: ${texts.length ? texts.join(', ') : 'no words'}`;
}

/** What code attaches to the designer's message about the current version (plan A4): its picture, the words not on it, the empty areas and the parts the designer names. */
export async function pageForContent(ctx: SlideCtx, w: DesignWork, parts: string[]): Promise<{ version: number | null; picture: ImageRef | null; notOnPage: string[]; space: string[]; parts: string[] }> {
  const v = currentOf(w, ctx.slide.id);
  if (!v) return { version: null, picture: null, notOnPage: [], space: [], parts: [] };
  const conceptId = w.conceptId!;
  const [design, report] = await Promise.all([loadDesign(ctx, conceptId, v.n), loadReport(ctx, conceptId, v.n)]);
  return {
    version: v.n, picture: { ...pictureOf(ctx, conceptId, v.n), caption: `the designer's ${ctx.slide.id}, version ${v.n}` },
    notOnPage: notOnPage(design, ctx.s.copy), space: spaceLines(report),
    parts: parts.flatMap((id) => partForContent(design, id) ?? []),
  };
}

/** Whether a part with this id is on the current version. */
export async function hasPart(ctx: SlideCtx, w: DesignWork, id: string): Promise<boolean> {
  const v = currentOf(w, ctx.slide.id);
  return !!v && !!findNode(await loadDesign(ctx, w.conceptId!, v.n), id);
}
