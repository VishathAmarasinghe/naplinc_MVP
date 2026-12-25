import { toJpeg } from '@vb/assets';
import { renderPage } from '@vb/renderer';
import { COST_CAP_USD, openClaims, StorylineSchema, walkNodes, type ClaimReport, type CostEntry, type Design } from '@vb/schema';
import { newRunId } from '../chat/jobs.ts';
import { foreignName, projectRuntime } from '../look.ts';
import { RunBudget } from '../models/budget.ts';
import { claimCheck } from '../nodes/claimCheck.ts';
import { claimTexts } from '../nodes/claimTexts.ts';
import { serverRenderCtx } from '../renderCtx.ts';
import type { Runtime } from '../runtime.ts';
import { observeRun } from '../trace/langfuse.ts';
import { readAltTexts, readPostText } from './postText.ts';
import { zipOf } from './zip.ts';

/** `png`: one picture per slide; `zip`: the same in one file, for Instagram; `pdf`: one document, for LinkedIn. */
export type ExportFormat = 'png' | 'zip' | 'pdf';
export type ExportedFile = { /** Only for the picture of one slide. */ pageId?: string; name: string; url: string; bytes: number };
export type ExportResult =
  | { ok: true; version: number; files: ExportedFile[]; report: ClaimReport; /** The text to post with it, and what each slide says and shows for people who cannot see it. */ postText: string; altTexts: { pageId: string; text: string }[] }
  | { ok: false; reason: 'claims_open'; report: ClaimReport }
  /** The name of the brand the templates were written for stands on somebody else's carousel. */
  | { ok: false; reason: 'foreign_name'; report: ClaimReport; texts: string[]; /** The same texts, to be found on the slides. */ parts: { pageId: string; partId: string; text: string }[] };

/** LinkedIn takes larger files, but slowly; the plan holds every carousel under this. */
export const PDF_MAX_BYTES = 10 * 1024 * 1024;
const JPEG_QUALITIES = [92, 82, 70, 55];

/** The claim check as a trace of its own: the export is asked for outside any run. */
function checkClaims(rt: Runtime, projectId: string, design: Design): Promise<{ report: ClaimReport; costs: CostEntry[] }> {
  const runId = newRunId();
  return observeRun('check-claims', 'evaluator', { projectId, runId, tags: ['export', design.format.kind] }, () => ({ input: { version: design.version } }), async (o) => {
    const r = await claimCheck(rt, { projectId, runId, design, budget: new RunBudget(COST_CAP_USD) });
    o.update(() => ({ output: r.report }));
    return r;
  });
}

/** The claim report of the saved design, brought up to date (only texts that changed are asked about). */
export async function currentClaims(rt: Runtime, projectId: string): Promise<{ report: ClaimReport; costs: CostEntry[] }> {
  const design = await rt.store.loadDesign(projectId);
  return checkClaims(rt, projectId, design);
}

/** Texts with the template's sample name on another user's carousel. Words the user typed on the canvas are theirs. */
async function foreignNames(rt: Runtime, projectId: string, design: Design): Promise<{ pageId: string; partId: string; text: string }[]> {
  const buf = await rt.store.readProjectFile(projectId, 'source/storyline.json');
  const story = buf ? StorylineSchema.safeParse(JSON.parse(buf.toString('utf8'))) : null;
  const approved = story?.success ? story.data.slides.flatMap((x) => [x.title, ...x.texts]).map((t) => t.text).join(' ') : '';
  const byHand = new Set(design.pages.flatMap((p) => [...walkNodes(p.root)]).filter((n) => n.locked?.includes('runs')).map((n) => n.id));
  return claimTexts(design).flatMap((t) => (!byHand.has(t.partId) && foreignName(rt, t.text, approved) ? [{ pageId: t.pageId, partId: t.partId, text: t.text }] : []));
}

/** One PDF with every page at the size of a slide. Text stays text; only a file that would be too large is made of pictures. */
export async function pdfOf(rt: Runtime, htmls: string[], maxBytes = PDF_MAX_BYTES): Promise<Buffer> {
  const pdf = await rt.measurer.pdf(htmls);
  if (pdf.length <= maxBytes) return pdf;
  const shots = await Promise.all(htmls.map((h) => rt.measurer.screenshot(h)));
  let smallest = pdf;
  for (const quality of JPEG_QUALITIES) {
    const pages = await Promise.all(shots.map(async (png) => `<!doctype html><html><head><style>*{margin:0;padding:0}img{display:block;width:100%}</style></head><body><img src="data:image/jpeg;base64,${(await toJpeg(png, quality)).toString('base64')}"></body></html>`));
    smallest = await rt.measurer.pdf(pages);
    if (smallest.length <= maxBytes) return smallest;
  }
  throw new Error(`The PDF is ${(smallest.length / 1024 / 1024).toFixed(1)} MB at its smallest; at most ${maxBytes / 1024 / 1024} MB is allowed`);
}

/**
 * Exports the saved design under exports/v<version>/. The words are checked first: an overstated or unsupported text the
 * user has not edited or accepted blocks the export (SYSTEM-CHANGES §7).
 */
export async function exportDesign(base: Runtime, projectId: string, format: ExportFormat = 'png'): Promise<ExportResult> {
  const rt = await projectRuntime(base, projectId);
  const design = await rt.store.loadDesign(projectId);
  const { report } = await checkClaims(rt, projectId, design);
  if (openClaims(report).length) return { ok: false, reason: 'claims_open', report };
  const parts = await foreignNames(rt, projectId, design);
  if (parts.length) return { ok: false, reason: 'foreign_name', report, texts: parts.map((p) => p.text), parts };

  const ctx = await serverRenderCtx(rt, projectId, 'export');
  const htmls = design.pages.map((page) => renderPage(design, page.id, ctx));
  const [postText, alt] = await Promise.all([readPostText(rt, projectId), readAltTexts(rt, projectId, design)]);
  const save = async (name: string, data: Buffer, pageId?: string): Promise<ExportedFile> => {
    const rel = `exports/v${design.version}/${name}`;
    await rt.store.writeProjectFile(projectId, rel, data);
    return { ...(pageId ? { pageId } : {}), name, url: `/files/projects/${projectId}/${rel}`, bytes: data.length };
  };
  const files: ExportedFile[] = [];
  if (format === 'pdf') files.push(await save('carousel.pdf', await pdfOf(rt, htmls)));
  else {
    const slides: { name: string; data: Buffer }[] = [];
    for (const [i, page] of design.pages.entries()) {
      // Two digits in the ZIP, so that slide 10 is not sorted before slide 2.
      const data = await rt.measurer.screenshot(htmls[i]!);
      slides.push({ name: `${String(i + 1).padStart(2, '0')}.png`, data });
      if (format === 'png') files.push(await save(`page-${i + 1}.png`, data, page.id));
    }
    if (format === 'zip') {
      files.push(await save('carousel.zip', zipOf([
        ...slides, { name: 'post-text.txt', data: Buffer.from(`${postText}\n`) }, { name: 'image-descriptions.txt', data: Buffer.from(`${alt.map((a) => a.text).join('\n\n')}\n`) },
      ])));
    }
  }
  return { ok: true, version: design.version, files, report, postText, altTexts: alt };
}
