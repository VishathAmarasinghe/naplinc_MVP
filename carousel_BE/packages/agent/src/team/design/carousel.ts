import { contactSheet } from '@vb/measure/node';
import { CLOSING_LAYOUT, COVER_LAYOUT, DesignSchema, TEAM_FILL_MAX_GAP, type CheckReport, type Design, type StyleSheet } from '@vb/schema';
import type { BranchState } from '../../graph/types.ts';
import { checkNodeV1 } from '../../nodes/check.ts';
import { drawVersion, loadDesign, versionDir, withSharedFooter } from './page.ts';
import { joinRunning } from './running.ts';
import { conceptOf, currentOf, forSlide, sheetOf, type DesignCtx, type DesignWork, type PageVersion } from './state.ts';

/** The slides of a look as one carousel: the version each ends with, one design, one picture of all, and the plain slide that stands in for one that failed. */

/**
 * The version a slide ends with: the one it stands at when nothing blocks it; else the last one that nothing blocks; else
 * the one with the fewest problems, the later of two equals.
 */
export function bestVersion(w: Pick<DesignWork, 'versions' | 'current'>, slideId: string): PageVersion | null {
  const now = currentOf(w, slideId);
  if (now && !now.blocked.length) return now;
  const mine = w.versions.filter((v) => v.slideId === slideId);
  return mine.filter((v) => !v.blocked.length).at(-1) ?? mine.reduce<PageVersion | null>((a, v) => (!a || v.blocked.length <= a.blocked.length ? v : a), null);
}

/** Every slide at the version it ends with. */
export const atBest = (w: DesignWork): DesignWork => ({ ...w, current: Object.fromEntries(w.slides.flatMap((id) => { const v = bestVersion(w, id); return v ? [[id, v.n]] : []; })) });

const pngOf = async (ctx: DesignCtx, w: DesignWork, slideId: string): Promise<Buffer> => {
  const file = `${versionDir(w.conceptId!, forSlide(ctx, slideId).slide.index, currentOf(w, slideId)!.n)}/page.png`;
  const png = await ctx.rt.store.readProjectFile(ctx.s.projectId, file);
  if (!png) throw new Error(`${file} is missing`);
  return png;
};
export const drawnSlides = (w: DesignWork): string[] => w.slides.filter((id) => currentOf(w, id));

/** All slides in one picture, in their order, as see_carousel shows them. Up to 5 in a row: every slide stays readable. */
export async function allSlidesPicture(ctx: DesignCtx, w: DesignWork): Promise<Buffer> {
  const ids = drawnSlides(w);
  const columns = ids.length <= 4 ? ids.length : Math.ceil(ids.length / 2);
  return contactSheet(await Promise.all(ids.map((id) => pngOf(ctx, w, id))), { columns, factor: 2, gap: 24, ground: 128 });
}

/** The picture of a look on its card, which has the shape of one slide. */
const cardPicture = async (ctx: DesignCtx, w: DesignWork): Promise<Buffer> => {
  const ids = drawnSlides(w);
  return contactSheet(await Promise.all(ids.map((id) => pngOf(ctx, w, id))), { columns: Math.ceil(Math.sqrt(ids.length)), factor: 2, gap: 24, aspect: 4 / 5, ground: 236 });
};

export type Assembled = { design: Design; report: CheckReport; work: DesignWork };

/**
 * The slides as one design in the order of the storyline, checked together and saved where the picker, the reports and the
 * export look (concepts/<id>/). Every slide takes the footer as it is now: the final review may have changed it.
 */
export async function assemble(ctx: DesignCtx, work: DesignWork): Promise<Assembled> {
  const w = atBest(work);
  const conceptId = w.conceptId!;
  const sheet = sheetOf(w);
  const parts = await Promise.all(drawnSlides(w).map(async (id) => {
    const at = forSlide(ctx, id);
    const v = currentOf(w, id)!;
    return withSharedFooter(at, w, await loadDesign(at, conceptId, v.n), v.background);
  }));
  const first = parts[0]!;
  const nodes = new Set<string>();
  const design = DesignSchema.parse({
    ...first, format: { ...first.format, kind: 'carousel' }, pages: joinRunning(parts.flatMap((d) => d.pages)),
    claims: parts.flatMap((d) => d.claims).filter((c) => !nodes.has(c.nodeId) && nodes.add(c.nodeId)), nextId: Math.max(...parts.map((d) => d.nextId)),
  });
  const branch: BranchState = { conceptId, concept: conceptOf(w), design, lost: [], reports: [], status: 'running', roundTrip: [] };
  // The words were judged slide by slide; here only what shows between slides and on each of them.
  const report = await checkNodeV1(ctx.rt, branch, { ...ctx.s, brief: undefined }, 'generation', { fill: { maxGap: TEAM_FILL_MAX_GAP, balanced: true }, sheet });
  const write = (file: string, data: string | Buffer) => ctx.rt.store.writeProjectFile(ctx.s.projectId, `concepts/${conceptId}/${file}`, data);
  await Promise.all([
    write('design.json', JSON.stringify(design, null, 2)), write('checks.json', JSON.stringify(report, null, 2)), write('style.json', JSON.stringify(sheet, null, 2)),
    write('render.png', await cardPicture(ctx, w)), write('all-slides.png', await allSlidesPicture(ctx, w)),
  ]);
  return { design, report, work: w };
}

const escape = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** A slide's words set plainly in the style of the carousel: no slide is ever missing, whatever went wrong with its drawing. */
function plainHtml(sheet: StyleSheet, at: { title: string; texts: { text: string; kind: string }[]; role: 'cover' | 'content' | 'closing' }, ink: string): string {
  const { margin, sizes, title } = sheet;
  const width = 1080 - 2 * margin;
  const big = at.role === 'cover' ? sizes.coverTitle : sizes.title;
  const top = at.role === 'content' ? title.top : margin + 160;
  const role = (kind: string) => (kind === 'item' ? 'title' : kind === 'source' ? 'source' : kind === 'label' || kind === 'small' ? 'label' : 'body');
  const texts = at.texts.map((t, i) => `<p data-name="Text ${i + 1}" data-role="${role(t.kind)}" style="line-height:1.35;color:var(--${ink})">${escape(t.text)}</p>`).join('');
  return `<div data-name="Page" style="position:relative;width:1080px;height:1350px">
<h2 data-name="Title" data-role="headline" style="position:absolute;left:${margin}px;top:${top}px;width:${width}px;font-size:${big}px;line-height:1.1;text-align:${title.align};color:var(--${ink})">${escape(at.title)}</h2>
${texts ? `<div data-name="Texts" style="position:absolute;left:${margin}px;top:${at.role === 'content' ? 560 : 780}px;width:${width}px;display:flex;flex-direction:column;gap:${Math.max(16, Math.min(40, Math.floor(480 / at.texts.length) - 60))}px;text-align:${title.align}">${texts}</div>` : ''}</div>`;
}

/** Draws the plain slide as a version like any other. */
export async function plainSlide(ctx: DesignCtx, w: DesignWork, slideId: string): Promise<DesignWork> {
  const at = forSlide(ctx, slideId);
  const sheet = sheetOf(w);
  const { copy } = at.s;
  const planned = sheet.slides.find((x) => x.slideId === slideId);
  const background = sheet.backgrounds.find((b) => b.name === planned?.background) ?? sheet.backgrounds[0]!;
  const texts = [...copy.texts, ...(copy.callToAction ? [{ text: copy.callToAction, kind: 'item' }] : [])];
  const html = plainHtml(sheet, { title: copy.headline.text, texts: [...(at.slide.step ? [{ text: `Step ${at.slide.step.n}`, kind: 'label' }] : []), ...texts], role: at.slide.role }, background.ink);
  const layout = at.slide.role === 'cover' ? COVER_LAYOUT : at.slide.role === 'closing' ? CLOSING_LAYOUT : planned?.layout ?? sheet.layouts[0]!.name;
  const a = await drawVersion(ctx, w, { slideId, review: '', outcome: 'first', expect: '', goals: [], layoutPlan: 'plain: the words only', layout, background: background.name, html });
  if (!a.patch?.versions) throw new Error(`${slideId}: ${a.text}`);
  return { ...w, ...a.patch };
}
