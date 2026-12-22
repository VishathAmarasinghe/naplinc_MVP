import { createIdGen, ensureFooter, sourceLabel } from '@vb/converter';
import { cropPng } from '@vb/measure/node';
import { DesignSchema, TEAM_FILL_MAX_GAP, TEAM_LIMITS, themeTokens, walkNodes, type CheckReport, type CopySheet, type Design, type DesignDraft, type DrawPageArgs, type LostItem, type PageMeasurement } from '@vb/schema';
import type { BranchState } from '../../graph/types.ts';
import { designHash } from '../../graph/designHash.ts';
import { checkNodeV1 } from '../../nodes/check.ts';
import { claimTexts } from '../../nodes/claimTexts.ts';
import { convertNode } from '../../nodes/convert.ts';
import { conceptTheme, draftHtml, layoutPlanText, toDraftPages } from '../../nodes/design.ts';
import { measureDesign } from '../../renderCtx.ts';
import { outlineDesign } from '../../tools/outline.ts';
import type { ToolAnswer } from '../loop.ts';
import type { ImageRef } from '../history.ts';
import { findNode } from '@vb/ops';
import { claimsOf, isWordLine, judgePage, markSources, notOnPage, spaceLines, type Judgement } from './gate.ts';
import { partLabel } from '../../tools/outline.ts';
import { conceptOf, versionOf, type DesignCtx, type DesignWork, type PageVersion } from './state.ts';

/**
 * The one path of every change (docs/two-agent-plan.md, phase 2): a page becomes a design, is checked, compared with the
 * approved words, photographed and saved as a version. A version is a folder of files; the state only keeps its number
 * and what is wrong with it.
 */

const INFO_MAX = 12;
const LOST_MAX = 10;
/** A close-up shows the part with a little of what is around it; a part that fills most of the page needs none. */
const CLOSE_UP = { pad: 24, maxShare: 0.5 } as const;

export const versionDir = (conceptId: string, n: number) => `concepts/${conceptId}/versions/${n}`;
const pictureOf = (conceptId: string, n: number): ImageRef => ({ file: `${versionDir(conceptId, n)}/page.png`, detail: 'high', caption: `version ${n}` });

async function readJson<T>(ctx: DesignCtx, file: string): Promise<T> {
  const buf = await ctx.rt.store.readProjectFile(ctx.s.projectId, file);
  if (!buf) throw new Error(`${file} is missing`);
  return JSON.parse(buf.toString('utf8')) as T;
}
export const loadDesign = (ctx: DesignCtx, conceptId: string, n: number): Promise<Design> => readJson(ctx, `${versionDir(conceptId, n)}/design.json`);
export const loadReport = (ctx: DesignCtx, conceptId: string, n: number): Promise<CheckReport> => readJson(ctx, `${versionDir(conceptId, n)}/checks.json`);

const branchOf = (w: DesignWork, over: Partial<BranchState>): BranchState => ({
  conceptId: w.conceptId!, concept: conceptOf(w), lost: [], reports: [], rounds: 0, status: 'running', roundTrip: [], ...over,
});

/** The approved source lines, said in the footer beside the brand when the page itself does not show them. */
export const approvedSourceLine = (copy: CopySheet): string | null => copy.texts.filter((t) => t.kind === 'source').map((t) => t.text).join(' · ') || null;

/** The facts behind the words on the page, and the source line they need in the footer. */
function withSources(ctx: DesignCtx, drawn: Design): Design {
  const design = markSources(drawn, ctx.s.copy!);
  const { claims, showsSource } = claimsOf(design, ctx.s.copy!);
  const used = [...new Set(claims.flatMap((c) => c.factIds))];
  const label = showsSource ? null : approvedSourceLine(ctx.s.copy!) ?? sourceLabel(ctx.s.sources, used, ctx.s.facts);
  const ids = createIdGen(design.nextId);
  const pages = design.pages.map((p) => ({ ...p, root: ensureFooter(p.root, { brand: ctx.rt.brand, sourceLabel: label, footerNote: p.footerNote ?? null, ids }) }));
  const next: Design = { ...design, pages, claims, nextId: Math.max(design.nextId, ids.peek()) };
  const ok = DesignSchema.safeParse(next);
  if (!ok.success) throw new Error(`the page is not a valid design: ${ok.error.issues[0]!.path.join('.')}: ${ok.error.issues[0]!.message}`);
  return next;
}

const FLAT = 'The background is one flat colour and nothing lies behind the content. Fine when it is a choice: say why in your review. Otherwise give it depth (see Backgrounds).';
/** Only solid layers, and no part with the role decoration. */
function flatBackground(design: Design): boolean {
  const page = design.pages[0]!;
  return (page.background ?? []).every((l) => l.type === 'solid') && ![...walkNodes(page.root)].some((n) => n.role === 'decoration');
}

/** Where the designer turns when the words are the problem: the content agent, while conversations are left (plan A4). */
export function askForWords(w: Pick<DesignWork, 'exchanges'>): string {
  if (w.exchanges >= TEAM_LIMITS.exchanges) return '';
  return 'The words are the content agent\'s. If the page needs a text that is not approved (a caption, a heading for a group, a shorter line), do not make one up: ask the content agent with message_content, saying what the text is for and how much room it has. It can save new words for this draft.';
}

const section = (title: string, lines: string[]) => (lines.length ? `${title}\n${lines.map((l) => `- ${l}`).join('\n')}` : '');
const lostLine = (l: LostItem) => `${l.what} at ${l.where}: ${l.reason}`;

/** What the designer reads about a version, beside its picture. */
function describe(v: PageVersion, j: Pick<Judgement, 'info'>, w: DesignWork, design: Design, m: PageMeasurement | undefined, fresh: LostItem[]): string {
  const boxes = new Map((m?.nodes ?? []).filter((n) => !n.itemId).map((n) => [n.id, n.box]));
  const at = (id: string) => { const b = boxes.get(id); return b ? ` · x ${Math.round(b.x)}–${Math.round(b.x + b.w)}, y ${Math.round(b.y)}–${Math.round(b.y + b.h)}` : null; };
  const more = (xs: string[], max: number) => (xs.length > max ? [...xs.slice(0, max), `and ${xs.length - max} more`] : xs);
  return [
    `This is version ${v.n}. Look at the picture before you read on.`,
    v.blocked.length ? section('Blocked: it cannot be submitted until these are solved.', v.blocked) : 'Nothing blocks it.',
    v.blocked.some(isWordLine) ? askForWords(w) : '',
    section('Measured, for your judgement (not blocked):', more([...(flatBackground(design) ? [FLAT] : []), ...j.info], INFO_MAX)),
    section('Removed or changed when your HTML was converted:', more(fresh.map(lostLine), LOST_MAX)),
    v.added.length ? `Labels of your own on the page: ${v.added.map((a) => `"${a}"`).join(', ')}.` : '',
    `Parts (id, role, name, size, place), for edit_page:\n${outlineDesign(design, at)}`,
  ].filter(Boolean).join('\n\n');
}

/** Checks, photographs and saves one version, and says how it went. `closeUp`: a part that was drawn new. */
async function saveVersion(ctx: DesignCtx, w: DesignWork, made: {
  by: PageVersion['by']; review: string; from: number | null; design: Design; lost: LostItem[]; fresh: LostItem[]; overLimit?: boolean; roundTrip?: BranchState['roundTrip']; draft?: DesignDraft; closeUp?: string; note?: string;
}): Promise<{ version: PageVersion; answer: ToolAnswer<DesignWork> }> {
  const { rt, s } = ctx;
  const conceptId = w.conceptId!;
  const n = w.versions.length + 1;
  const dir = versionDir(conceptId, n);
  const design = withSources(ctx, made.design);
  const pageId = design.pages[0]!.id;
  const report = await checkNodeV1(rt, branchOf(w, { design, lost: made.lost, roundTrip: made.roundTrip ?? [], ...(made.overLimit ? { overLimit: true } : {}) }), s, 'generation', {
    pixels: true, fill: { maxGap: TEAM_FILL_MAX_GAP, balanced: true },
  });
  const j = judgePage(design, report, s.copy!);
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
  const version: PageVersion = { n, by: made.by, from: made.from, review: made.review.trim(), blocked: j.blocked, gap: j.gap, added: j.added, lost: made.lost };
  const images: ImageRef[] = [];
  const box = made.closeUp ? m.nodes.find((x) => x.id === made.closeUp && !x.itemId)?.box : undefined;
  if (box && box.w * box.h < CLOSE_UP.maxShare * m.w * m.h) {
    const { pad } = CLOSE_UP;
    const crop = cropPng(png, { x: box.x - pad, y: box.y - pad, w: box.w + 2 * pad, h: box.h + 2 * pad });
    if (crop) {
      await write('close-up.png', crop);
      images.push({ file: `${dir}/close-up.png`, detail: 'high', caption: `the new drawing in version ${n}, close up` });
    }
  }
  images.push(pictureOf(conceptId, n));
  ctx.emit({ type: 'draft_updated', branch: conceptId, version: n, thumbnail: `/files/projects/${s.projectId}/${dir}/page.png?v=${designHash(design).slice(0, 12)}`, blocked: j.blocked.length });
  return {
    version,
    answer: {
      text: [made.note ?? '', describe(version, j, w, design, m, made.fresh)].filter(Boolean).join('\n\n'), images,
      patch: { versions: [...w.versions, version], current: n, gapAsked: false },
    },
  };
}

/** A whole page from the designer's HTML. A page that cannot be converted is an answer, not the end of the draft. */
export async function drawVersion(ctx: DesignCtx, w: DesignWork, args: DrawPageArgs): Promise<ToolAnswer<DesignWork>> {
  const { rt, s } = ctx;
  if (!args.html.trim()) return { text: 'Not drawn: html is empty. Send the whole page.' };
  const concept = conceptOf(w);
  const theme = conceptTheme(rt.brand, concept);
  const pages = toDraftPages([{ role: 'cover', layoutPlan: args.layoutPlan, html: args.html, blockJson: null, background: args.background, footerNote: args.footerNote }]);
  const draft: DesignDraft = { conceptId: concept.id, approach: 'free', theme, tokens: themeTokens(rt.brand, theme), pages, usedFactIds: [], round: 0 };
  const converted = { ...branchOf(w, { draft }), ...(await convertNode(rt, s, branchOf(w, { draft }))) };
  // A page of which nothing is left would only cost a draw.
  const empty = converted.design && !claimTexts(converted.design).length;
  if (!converted.design || empty) return { text: `Not drawn: ${empty ? `the page has no words after conversion (${converted.lost.slice(0, LOST_MAX).map(lostLine).join('; ') || 'no text element was found'})` : converted.reason ?? 'the page could not be converted'}. ${w.current ? `You are still at version ${w.current}. ` : ''}Correct the HTML and send the whole page again. This did not count as a draw.` };
  const { answer } = await saveVersion(ctx, w, {
    by: 'draw', review: args.review, from: null, design: converted.design, lost: converted.lost, fresh: converted.lost, roundTrip: converted.roundTrip, draft, ...(converted.overLimit ? { overLimit: true } : {}),
  });
  return { ...answer, patch: { ...answer.patch, draws: w.draws + 1 } };
}

/** The current page after an edit. */
export async function editVersion(ctx: DesignCtx, w: DesignWork, edit: { review: string; design: Design; lost: LostItem[]; closeUp?: string; note: string }): Promise<ToolAnswer<DesignWork>> {
  const from = versionOf(w, w.current)!;
  return (await saveVersion(ctx, w, { by: 'edit', review: edit.review, from: from.n, design: edit.design, lost: [...from.lost, ...edit.lost], fresh: edit.lost, note: edit.note, ...(edit.closeUp ? { closeUp: edit.closeUp } : {}) })).answer;
}

/** An earlier version as it was: its design, its picture and what was wrong with it. */
export async function showVersion(ctx: DesignCtx, w: DesignWork, v: PageVersion): Promise<ToolAnswer<DesignWork>> {
  const conceptId = w.conceptId!;
  const design = await loadDesign(ctx, conceptId, v.n);
  const j = judgePage(design, await loadReport(ctx, conceptId, v.n), ctx.s.copy!);
  const pageId = design.pages[0]!.id;
  const m = (await measureDesign(ctx.rt, ctx.s.projectId, design, [pageId]))[pageId]!.m;
  return { text: describe(v, j, w, design, m, []), images: [pictureOf(conceptId, v.n)], patch: { current: v.n, gapAsked: false } };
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
export async function pageForContent(ctx: DesignCtx, w: DesignWork, parts: string[]): Promise<{ version: number | null; picture: ImageRef | null; notOnPage: string[]; space: string[]; parts: string[] }> {
  const v = versionOf(w, w.current);
  if (!v) return { version: null, picture: null, notOnPage: [], space: [], parts: [] };
  const conceptId = w.conceptId!;
  const [design, report] = await Promise.all([loadDesign(ctx, conceptId, v.n), loadReport(ctx, conceptId, v.n)]);
  return {
    version: v.n, picture: { ...pictureOf(conceptId, v.n), caption: `the designer's version ${v.n}` },
    notOnPage: notOnPage(design, ctx.s.copy!), space: spaceLines(report),
    parts: parts.flatMap((id) => partForContent(design, id) ?? []),
  };
}

/** Whether a part with this id is on the current version. */
export async function hasPart(ctx: DesignCtx, w: DesignWork, id: string): Promise<boolean> {
  return w.current !== null && !!findNode(await loadDesign(ctx, w.conceptId!, w.current), id);
}
