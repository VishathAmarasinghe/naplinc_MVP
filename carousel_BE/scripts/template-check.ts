/**
 * Plan "design tools", step C: every template on every test carousel. No word is lost, and nothing is cut off or overlaps
 * without being listed. The words are counted here a second time, apart from the code that places them.
 *   npx tsx scripts/template-check.ts <test workspace> <part> <of> [look|slides] [folder for pictures] [only this template]
 * The workspace comes from scripts/test-workspace.ts; it is only read. Run it in four parts at once.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { createRuntime, measureDesign, planTemplate, serverRenderCtx, swallowed } from '@vb/agent';
import { toJpeg } from '@vb/assets';
import { runLayoutChecks } from '@vb/checks';
import { apply, brandParts, deepEqual, knownWords } from '@vb/ops';
import { renderPage } from '@vb/renderer';
import { walkNodes, type Design, type ElementNode, type TemplateSlidePlan } from '@vb/schema';
import { galleryTemplate, indexSettings, templateShelf } from '@vb/templates';
import sharp from 'sharp';

const [workspace = '', part = '0', of = '1', only = '', pictures = '', wanted = ''] = process.argv.slice(2);
if (!workspace) throw new Error('Usage: tsx scripts/template-check.ts <test workspace> <part> <of> [look|slides] [pictures] [template]');
const rt = await createRuntime({ workspace: resolve(workspace) });
const shelf = templateShelf(indexSettings(process.cwd()).catalog);
const ctx = { brand: rt.brand, icon: () => undefined, assetUrl: (id: string) => id, assets: {}, filesBaseUrl: '/files', mode: 'export' as const };
if (pictures) await mkdir(pictures, { recursive: true });

const OWNERS = [{ name: 'Naplinc', handle: '@naplinc' }, { name: 'Test Person', handle: '@test' }];
/** Every word on a slide, how often: also in drawings, without whose carousel it is and without lone numbers, which code counts. */
function wordsOn(design: Design, pageId: string): Map<string, number> {
  const brand = new Set(brandParts(design, knownWords({ words: { ...OWNERS[0]!, company: '', website: '' }, former: [] }, OWNERS)).flatMap((p) => [...walkNodes(p.node)].map((n) => n.id)));
  const out = new Map<string, number>();
  for (const n of walkNodes(design.pages.find((p) => p.id === pageId)!.root) as Iterable<ElementNode>) {
    if (n.hidden || brand.has(n.id)) continue;
    // "Step 2 of 5" beside a large 2 is said once.
    for (const w of (n.runs ?? []).map((r) => r.text).join('').toLowerCase().replace(/^\s*step \d+( of \d+)?\s*$/, '').split(/[\s]+/)) if (w && !/^\W*\d{1,2}\W*$/.test(w)) out.set(w, (out.get(w) ?? 0) + 1);
  }
  return out;
}

const projects = (await rt.store.listProjects()).filter((p) => /^(Real \d|Template (dark-tape-labels|winding-road-map))$/.test(p.name)).sort((a, b) => a.name.localeCompare(b.name));
const jobs = (await shelf.list()).filter((t) => !wanted || t.slug === wanted).flatMap((t) => projects.flatMap((project) => (['look', 'slides'] as const).filter((x) => !only || x === only).map((take) => ({ t, project, take })))).filter((_, i) => i % Number(of) === Number(part));
const n = { plans: 0, slides: 0, filled: 0, own: 0, extra: 0, smaller: 0, listed: 0, lost: 0, silent: 0 };
const reasons = new Map<string, number>();
const problems: string[] = [];
let slowest = 0;

/** The carousel as it was is the same for every template. */
const known = new Map<string, ReturnType<typeof measureDesign>>();
const measuredOnce = (id: string, d: Design) => known.get(id) ?? known.set(id, measureDesign(rt, id, d)).get(id)!;

async function run({ t, project, take }: (typeof jobs)[number]): Promise<void> {
  const design = await rt.store.loadDesign(project.id);
  const template = (await shelf.load(t.slug))!;
  const card = await galleryTemplate(template, 'x', { ctx, brand: rt.brand });
  const t0 = Date.now();
  const plan = await planTemplate(rt, project.id, design, { template, look: card.look, take, dataLayout: async () => false });
  slowest = Math.max(slowest, Date.now() - t0);
  const done = apply(design, plan.ops, { author: 'user' });
  const name = `${t.slug} on ${project.name} (${take})`;
  if (done.skipped.length) problems.push(`${name}: refused: ${done.skipped[0]!.message}`);
  const back = apply(done.design, [...done.inverse], { author: 'user', autoLock: false });
  // What a hand edit locks stays locked here; the app goes back to the saved version instead.
  const bare = (d: Design) => JSON.parse(JSON.stringify(d.pages, (k, v: unknown) => (k === 'locked' ? undefined : v))) as unknown;
  if (!deepEqual(bare(back.design), bare(design))) problems.push(`${name}: undo does not bring the slides back`);
  const [boxes, after] = await Promise.all([measuredOnce(project.id, design), measureDesign(rt, project.id, done.design)]);
  const found = (d: Design, m: typeof boxes, id: string) => runLayoutChecks(d, id, m[id]!.m, rt.brand);
  n.plans++;
  for (const [i, s] of plan.slides.entries()) {
    n.slides++;
    if (s.layout) n.filled++; else if (take === 'slides') { n.own++; reasons.set(s.why ?? '?', (reasons.get(s.why ?? '?') ?? 0) + 1); }
    n.extra += s.texts.filter((x) => x.state === 'extra').length;
    n.smaller += s.texts.filter((x) => x.state === 'smaller').length;
    const [before, later] = [wordsOn(design, s.pageId), wordsOn(done.design, s.pageId)];
    const lost = [...before].filter(([w, k]) => (later.get(w) ?? 0) < k && !s.texts.some((x) => x.state === 'out' && x.text.toLowerCase().includes(w)));
    if (lost.length) { n.lost++; problems.push(`${name}, slide ${i + 1} (${s.layout ?? 'own'}): lost ${lost.map(([w]) => w).join(' ')}`); }
    const had = new Set(found(design, boxes, s.pageId).map((x) => `${x.check} ${x.nodeId}`));
    const seen = (m: typeof boxes) => ({ m: m[s.pageId]!.m, items: [] });
    const bad = [...found(done.design, after, s.pageId), ...swallowed(seen(after), s.pageId, seen(boxes))].filter((x) => ['overflow', 'overlap'].includes(x.check) && !had.has(`${x.check} ${x.nodeId}`));
    if (s.problems.length) n.listed++;
    const silent = bad.filter((x) => !s.problems.includes(x.message) && !(s.layout && inPicture(done.design, s, x.nodeId)));
    if (silent.length) { n.silent++; problems.push(`${name}, slide ${i + 1} (${s.layout ?? 'own'}): not listed: ${silent[0]!.message}`); }
  }
  if (pictures) {
    const c = await serverRenderCtx(rt, project.id, 'export');
    const [w, h] = [216, 270];
    const row = async (d: Design) => Promise.all(d.pages.map(async (p) => sharp(await rt.measurer.screenshot(renderPage(d, p.id, c))).resize(w, h).toBuffer()));
    const [a, b] = await Promise.all([row(design), row(done.design)]);
    const sheet = await sharp({ create: { width: a.length * (w + 6), height: 2 * h + 6, channels: 3, background: '#808080' } }).composite([...a.map((input, i) => ({ input, left: i * (w + 6), top: 0 })), ...b.map((input, i) => ({ input, left: i * (w + 6), top: h + 6 }))]).png().toBuffer();
    await writeFile(join(pictures, `${take}-${t.slug}-${project.name.replace(/\W+/g, '_')}.jpg`), await toJpeg(sheet, 80));
  }
}
/** Words that already lay on each other in the user's own picture lie on each other there still. */
const inPicture = (d: Design, s: TemplateSlidePlan, id: string | undefined) => { const p = d.pages.find((x) => x.id === s.pageId)!; const pic = [...walkNodes(p.root)].find((x) => x.name === 'Picture'); return !!pic && [...walkNodes(pic)].some((x) => x.id === id); };

const queue = [...jobs];
await Promise.all(Array.from({ length: 2 }, async () => { for (let job = queue.shift(); job; job = queue.shift()) await run(job).catch((e: unknown) => { problems.push(`${job!.t.slug} on ${job!.project.name} (${job!.take}): ${e instanceof Error ? e.stack : e}`); }); }));
await rt.measurer.close();
console.log(JSON.stringify({ ...n, slowestMs: slowest, reasons: Object.fromEntries(reasons) }));
for (const p of problems) console.log(`- ${p}`);
if (problems.length) process.exitCode = 1;
