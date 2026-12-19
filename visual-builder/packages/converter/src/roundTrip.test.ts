import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { createIconIndex, type IconIndex } from '@vb/assets';
import { createMeasurer, pixelDiff, type Measurer } from '@vb/measure/node';
import type { RenderCtx } from '@vb/renderer';
import { DesignSchema, loadBrand, themeTokens, type DesignDraft, type Fact, type Source } from '@vb/schema';
import { draftToDesign } from './draftToDesign.ts';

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
