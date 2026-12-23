import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { createIconIndex, iconCandidates, type IconIndex } from '@vb/assets';
import { runCompositionChecks, runDesignChecks, runLayoutChecks } from '@vb/checks';
import { createMeasurer, pixelDiff, type Measurer } from '@vb/measure/node';
import { renderPage, type RenderCtx } from '@vb/renderer';
import { DesignSchema, PIXEL_DIFF_MAX_PERCENT, loadBrand, themeTokens, type DesignDraft, type Fact, type Source } from '@vb/schema';
import { draftToDesign } from './draftToDesign.ts';
import { headlineOf } from './headlineOf.ts';

const WORKSPACE = fileURLToPath(new URL('../../../workspace', import.meta.url));
const brand = loadBrand(JSON.parse(readFileSync(`${WORKSPACE}/brand.json`, 'utf8')));
const fixture = (name: string) => readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8');

let measurer: Measurer;
let icons: IconIndex;
beforeAll(async () => {
  measurer = await createMeasurer({ filesRoot: WORKSPACE, poolSize: 2 });
  icons = await createIconIndex(`${WORKSPACE}/icons/tabler`);
});
afterAll(async () => { await measurer?.close(); });

const ctx = (): RenderCtx => ({
  brand, icon: (n) => icons.get(n), assetUrl: (id) => `http://vb.local/files/${id}`, assets: {}, filesBaseUrl: 'http://vb.local/files', mode: 'export',
});

const sources: Source[] = [{ id: 's1', kind: 'link', publisher: 'Sonar survey', publishedAt: '2026-01-14', url: 'https://x.example.com', role: 'original', paragraphs: [] }];
const facts: Fact[] = [{ id: 'f1', claim: '62% reuse', quote: '62% reuse', sourceId: 's1', paragraphId: 'p1', numbers: [], approved: true }];

const draftOf = (html: string): DesignDraft => ({
  conceptId: 'c1', approach: 'free', tokens: themeTokens(brand, 'night'), usedFactIds: ['f1'], round: 0,
  pages: [{ id: 'p1', html, background: [{ type: 'gradient', angle: 160, from: '$bg', to: '$bg-dark' }] }],
});

test.each(['free-doors.html', 'free-timeline.html', 'free-news.html'])('round trip: %s differs by under 0.1% (S9 on fixtures)', async (name) => {
  const r = await draftToDesign(draftOf(fixture(name)), {
    ctx: ctx(), brand, format: 'single', theme: 'night', screenshot: (html) => measurer.screenshot(html), diff: pixelDiff,
    iconSearch: (q) => icons.search(q, 1)[0]?.name ?? null, assetIds: new Set(), sources, facts,
  });
  console.log(name, r.roundTrip, r.lost.map((l) => `${l.kind}:${l.what}`));
  expect(r.roundTrip).toHaveLength(1);
  expect(r.roundTrip[0]!.percent).toBeLessThan(0.1);
  expect(r.overLimit).toBe(false);
  expect(() => DesignSchema.parse(r.design)).not.toThrow();
  // the footer is added after the round trip: brand always, source only on pages with claims
  const footer = r.design.pages[0]!.root.children!.find((n) => n.name === 'Footer');
  expect(footer).toBeTruthy();
}, 60_000);

test.each(['diagram-flow.html', 'diagram-cycle.html', 'diagram-matrix.html', 'icon-hero.html'])('round trip and layout checks: %s (vb4 P3.1, P3.2)', async (name) => {
  const r = await draftToDesign(draftOf(fixture(name)), {
    ctx: ctx(), brand, format: 'single', theme: 'night', screenshot: (html) => measurer.screenshot(html), diff: pixelDiff,
    iconSearch: (q) => iconCandidates(icons, q, 3), assetIds: new Set(), sources, facts,
  });
  expect(r.lost).toEqual([]);
  expect(r.roundTrip[0]!.percent).toBeLessThan(PIXEL_DIFF_MAX_PERCENT);
  // A diagram drawn with the allowed shapes, arrows and text over it raises no layout or composition error.
  const m = await measurer.measure(renderPage(r.design, 'p1', ctx()), 'p1');
  const items = [...runLayoutChecks(r.design, 'p1', m, brand), ...runDesignChecks(r.design, 'p1', m, brand), ...runCompositionChecks(r.design, 'p1', m, { mode: 'generation', archetype: 'diagram' })];
  expect(items.filter((i) => i.severity === 'error').map((i) => i.message)).toEqual([]);
}, 60_000);

test('draftToDesign: a background picture the project does not have is left out and listed; the page keeps a base colour (vb4 P3.3)', async () => {
  const draft = draftOf(fixture('diagram-cycle.html'));
  draft.pages[0]!.background = [{ type: 'image', asset: 'a9', focus: { x: 0.5, y: 0.5 } }];
  const r = await draftToDesign(draft, {
    ctx: ctx(), brand, format: 'single', theme: 'night', screenshot: (html) => measurer.screenshot(html), diff: pixelDiff,
    iconSearch: () => null, assetIds: new Set(['a1']), sources, facts,
  });
  expect(r.design.pages[0]!.background).toEqual([{ type: 'solid', color: '$bg' }]);
  expect(r.lost).toEqual([expect.objectContaining({ what: 'background image "a9"' })]);
}, 60_000);

test('draftToDesign: a block page needs no round trip; claims and source line come through', async () => {
  const draft: DesignDraft = { ...draftOf(fixture('free-news.html')) };
  const r = await draftToDesign(draft, {
    ctx: ctx(), brand, format: 'single', theme: 'night', screenshot: (html) => measurer.screenshot(html), diff: pixelDiff,
    iconSearch: (q) => icons.search(q, 1)[0]?.name ?? null, assetIds: new Set(), sources, facts,
  });
  expect(r.design.claims.map((c) => c.factIds)).toEqual([['f1', 'f2'], []]);
  expect(JSON.stringify(r.design)).toContain('Source: Sonar survey, Jan 2026');
  const block = await draftToDesign({ ...draft, approach: 'block', pages: [{ id: 'p1', block: { id: 'block', type: 'block', block: 'bigStat', design: 'plain', data: { value: '62%', label: 'reuse', icon: null } }, background: [] }] }, {
    ctx: ctx(), brand, format: 'single', theme: 'night', screenshot: () => { throw new Error('no screenshot for a block page'); }, diff: pixelDiff,
    iconSearch: () => null, assetIds: new Set(), sources, facts,
  });
  expect(block.roundTrip).toEqual([{ pageId: 'p1', percent: 0, diffPixels: 0 }]);
  expect(block.design.pages[0]!.root.children![0]).toMatchObject({ type: 'block', block: 'bigStat' });
}, 60_000);

test('the fallback page: the kept headline with its fact, the block filling the page below it, and item ids that cannot clash with the page', async () => {
  const items = [{ id: 'p1', title: 'Unique', text: 'One password per account' }, { id: 'p1x', title: 'Manager', text: 'Let a manager remember them' }];
  const { design } = await draftToDesign({ ...draftOf(''), approach: 'block', pages: [{
    id: 'p1', background: [{ type: 'solid', color: '$bg' }], headline: { text: '62% reuse one password', factIds: ['f1'] },
    block: { id: 'block', type: 'block', block: 'numberedList', design: 'cards', data: { items } },
  }] }, {
    ctx: ctx(), brand, format: 'single', theme: 'night', screenshot: () => { throw new Error('no screenshot for a block page'); }, diff: pixelDiff,
    iconSearch: () => null, assetIds: new Set(), sources, facts,
  });
  const [headline, block] = design.pages[0]!.root.children!;
  expect(headline).toMatchObject({ role: 'headline', runs: [{ text: '62% reuse one password' }], style: { 'font-size': '96px' } });
  expect(block).toMatchObject({ type: 'block', fill: true });
  expect(design.claims).toEqual([expect.objectContaining({ nodeId: headline!.id, factIds: ['f1'] })]);
  const m = await measurer.measure(renderPage(design, 'p1', ctx()), 'p1');
  const box = m.nodes.find((n) => n.id === block!.id && !n.itemId)!.box;
  expect(Math.round(box.y + box.h)).toBe(1206);
}, 60_000);

test('headlineOf reads the page\'s headline across line breaks, with the facts it states', () => {
  expect(headlineOf('<div><p data-role="label">Kicker</p><h1 data-role="headline" data-fact="f1">62% <span data-fact="f2">reuse</span><br>passwords</h1><p data-fact="f3">x</p></div>'))
    .toEqual({ text: '62% reuse passwords', factIds: ['f1', 'f2'] });
  expect(headlineOf('<div><p>Nothing</p></div>')).toBeNull();
});

test('a filling block that is too tall for the page is reported, and five full cards under a two-line headline fit', async () => {
  const page = async (n: number, headline: string) => {
    const items = Array.from({ length: n }, () => ({ id: 'x', title: 'Step 1 + Step 2: Choose and install it', text: 'Whole-team manager with shared vaults; browser extension and phone app; sign in on both of them now' }));
    const { design } = await draftToDesign({ ...draftOf(''), approach: 'block', pages: [{ id: 'p1', background: [], headline: { text: headline, factIds: [] }, block: { id: 'b', type: 'block', block: 'numberedList', design: 'cards', data: { items } } }] }, {
      ctx: ctx(), brand, format: 'single', theme: 'night', screenshot: () => { throw new Error('none'); }, diff: pixelDiff, iconSearch: () => null, assetIds: new Set(), sources, facts,
    });
    const box = (await measurer.measure(renderPage(design, 'p1', ctx()), 'p1')).nodes.find((x) => x.id === design.pages[0]!.root.children![1]!.id && !x.itemId)!.box;
    return Math.round(box.y + box.h);
  };
  expect(await page(5, 'Secure first. Import second.')).toBeLessThanOrEqual(1206);
  expect(await page(5, 'A headline that is long enough to need three whole lines on this page')).toBeGreaterThan(1206);
}, 60_000);
