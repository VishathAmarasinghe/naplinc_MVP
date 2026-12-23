import { fileURLToPath } from 'node:url';
import { pixelDiff } from '@vb/measure/node';
import { renderPage, type RenderCtx } from '@vb/renderer';
import { loadBrand, PALETTES } from '@vb/schema';
import { beforeAll, expect, test } from 'vitest';
import brandJson from '../../../workspace/brand.json' with { type: 'json' };
import { loadTemplate, templateToDesign, type Template } from './index.ts';

const brand = loadBrand(brandJson);
const ctx: RenderCtx = { brand, icon: () => undefined, assetUrl: (id) => id, assets: {}, filesBaseUrl: '/files', mode: 'export' };
// The pixel comparison is the build script's job (npm run templates); here every picture is the same.
const blank = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGBgAAAABQABpfZFQAAAAABJRU5ErkJggg==', 'base64');
const args = { ctx, brand, screenshot: async () => blank, diff: (() => ({ percent: 0, diffPixels: 0 })) as unknown as typeof pixelDiff, iconSearch: () => null, assetIds: new Set<string>() };
let t: Template;
beforeAll(async () => { t = await loadTemplate(fileURLToPath(new URL('../../../templates', import.meta.url)), 'beige-line-art'); });

test('a template becomes a carousel with the slides asked for, repeats included, and its own theme', async () => {
  const { design, lost } = await templateToDesign(t, { ...args, slides: ['start', 'middle-step', 'middle-step', 'end'] });
  expect(lost).toEqual([]);
  expect(design.format.kind).toBe('carousel');
  expect(design.pages).toHaveLength(4);
  expect(design.fonts).toEqual(t.info.theme.fonts);
  expect(design.tokens.bg).toBe(t.info.theme.colors.bg);
});

test("the user's colours and fonts replace the template's, and the pages stay the same", async () => {
  const own = (await templateToDesign(t, args)).design;
  const colors = PALETTES.find((p) => p.slug === 'dark-2')!.colors;
  const mine = (await templateToDesign(t, { ...args, colors, fonts: { heading: { family: 'Anton', weight: 400 } } })).design;
  expect(mine.pages).toEqual(own.pages);
  const html = renderPage(mine, 'p1', ctx);
  expect(html).toContain('--bg:#1A2E47');
  expect(html).toContain("--font-heading:'Anton',sans-serif;--weight-heading:400");
  expect(html).toContain('/files/fonts/anton/anton-latin-400-normal.woff2');
  expect(JSON.stringify(mine.pages)).not.toMatch(/#[0-9A-F]{6}|DM Serif/i);
});

test('an unknown slide is named', async () => {
  await expect(async () => templateToDesign(t, { ...args, slides: ['middle-chart'] })).rejects.toThrow('no slide "middle-chart"');
});
