import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import brandJson from '../../../../workspace/brand.json' with { type: 'json' };
import sampleJson from '../../../schema/fixtures/sample-design.json' with { type: 'json' };
import { renderPage, type RenderCtx } from '@vb/renderer';
import { loadBrand, PageMeasurementSchema, type Design } from '@vb/schema';
import { createMeasurer, type Measurer } from './index.ts';

const workspace = fileURLToPath(new URL('../../../../workspace', import.meta.url));
const brand = loadBrand(brandJson);
const ctx: RenderCtx = { brand, icon: () => undefined, assetUrl: (id) => `http://vb.local/files/projects/x/assets/${id}`, assets: {}, filesBaseUrl: 'http://vb.local/files', mode: 'export' };
const design = sampleJson as unknown as Design;
const html = renderPage(design, design.pages[0]!.id, ctx);

const page = (body: string) => `<!doctype html><html><head><meta charset="utf-8"><style>*{margin:0}body{background:#fff}</style></head><body>${body}</body></html>`;

let m: Measurer;
const blocked: string[] = [];
beforeAll(async () => {
  m = await createMeasurer({ filesRoot: workspace, poolSize: 2, onBlocked: (url) => blocked.push(url) });
}, 60000);
afterAll(() => m?.close());

describe('measurer', () => {
  test('measure returns a node for every data-vb-id in the sample page and fontsReady true', async () => {
    const r = await m.measure(html, design.pages[0]!.id);
    const ids = [...html.matchAll(/data-vb-id="([^"]+)"/g)].map((x) => x[1]);
    expect(r.fontsReady).toBe(true);
    const measured = new Set(r.nodes.map((n) => n.id));
    for (const id of ids) expect(measured.has(id!), id).toBe(true);
  });

  test('measurePage result from Playwright has the PageMeasurement shape (same keys)', async () => {
    const r = await m.measure(html, design.pages[0]!.id);
    expect(Object.keys(r).sort()).toEqual(['fontsReady', 'h', 'nodes', 'pageId', 'w']);
    expect(() => PageMeasurementSchema.parse(r)).not.toThrow();
    expect(r.w).toBe(1080);
  });

  test('screenshot is 1080x1350 PNG', async () => {
    const png = PNG.sync.read(await m.screenshot(html));
    expect([png.width, png.height]).toEqual([1080, 1350]);
  });

  test('hideText screenshot of black text on white is all white', async () => {
    const big = page('<div data-vb-page="p1"><p style="color:#000;font-size:120px;line-height:1">Hello world text</p></div>');
    const shown = PNG.sync.read(await m.screenshot(big));
    const hidden = PNG.sync.read(await m.screenshot(big, { hideText: true }));
    const dark = (p: PNG) => { let n = 0; for (let i = 0; i < p.data.length; i += 4) if (p.data[i]! < 250) n++; return n; };
    expect(dark(shown)).toBeGreaterThan(100);
    expect(dark(hidden)).toBe(0);
  });

  test('requests outside baseUrl are aborted (an <img src="https://example.com/x.png"> never loads)', async () => {
    await m.screenshot(page('<img src="https://example.com/x.png">'));
    expect(blocked).toContain('https://example.com/x.png');
  });

  test('measurer reports lines and lastLineWords for a wrapped title ending in one word', async () => {
    // Monospace 50px: every character is the same width, so the wrap is predictable.
    const t = (id: string, chars: number, text: string) =>
      `<p data-vb-id="${id}" style="width:${chars}ch;font:400 50px/1.1 monospace">${text}</p>`;
    const html = page(`<div data-vb-page="p1" style="width:1080px;height:1350px"><div data-vb-id="root">${[
      t('a', 10, 'aaaa bbbb c'),
      t('b', 30, 'One line only'),
      t('c', 10, 'aaaa bbbb cc dd'),
    ].join('')}</div></div>`);
    const r = await m.measure(html, 'p1');
    const by = (id: string) => r.nodes.find((n) => n.id === id)!;
    expect(by('a')).toMatchObject({ lines: 2, lastLineWords: 1 });
    expect(by('b')).toMatchObject({ lines: 1, lastLineWords: 3 });
    expect(by('c')).toMatchObject({ lines: 2, lastLineWords: 2 });
    expect(by('root').lines).toBeUndefined();
  });

  test('pdf of two pages has 2 pages', async () => {
    const pdf = (await m.pdf([page('<p>one</p>'), page('<p>two</p>')])).toString('latin1');
    const pages = pdf.match(/\/Type\s*\/Page(?!s)/g) ?? [];
    expect(pages.length).toBe(2);
  });
});

test('a fixed-height box made for its tightly set lines is not cut off; a line too many, or hidden overflow, is', async () => {
  const box = (height: number, extra = '') => page(`<div data-vb-page="p1" style="width:1080px;height:1350px"><div data-vb-id="n1"><div data-vb-id="n2" style="height:${height}px;${extra}"><h1 data-vb-id="n3" style="font-size:96px;line-height:1.02">Passwords: one lane<br>per account</h1></div></div></div>`);
  const cut = async (h: string) => (await m.measure(h, 'p1')).nodes.find((n) => n.id === 'n2')!.clipped.y;
  expect(await cut(box(196))).toBeLessThan(1);
  expect(await cut(box(98))).toBeGreaterThan(90);
  expect(await cut(box(120, 'overflow:hidden'))).toBeGreaterThan(60);
});

