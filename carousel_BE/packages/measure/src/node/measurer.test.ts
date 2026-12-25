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

  test('onlyText shows the words in black on white, also where a picture lies over them (vb4 P3.3)', async () => {
    const page = (cover: string) => `<!doctype html><html><body style="margin:0"><div data-vb-page="p1" style="position:relative;width:1080px;height:1350px;background:#112233"><h1 style="position:absolute;left:0;top:0;font-size:96px;color:#ffffff">Words</h1>${cover}</div></body></html>`;
    const cover = '<div style="position:absolute;left:0;top:0;width:900px;height:400px;background:#ff0000"><img alt="" src="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22900%22 height=%22400%22%3E%3Crect width=%22900%22 height=%22400%22/%3E%3C/svg%3E"></div>';
    const [covered, plain] = (await Promise.all([m.screenshot(page(cover), { onlyText: true }), m.screenshot(page(''), { onlyText: true })])).map((b) => PNG.sync.read(b));
    const dark = (p: PNG) => { let n = 0; for (let i = 0; i < p.data.length; i += 4) if (p.data[i]! < 64) n++; return n; };
    expect(dark(plain!)).toBeGreaterThan(1000);
    expect(dark(covered!)).toBe(dark(plain!));
    expect([...covered!.data.subarray(-4)]).toEqual([255, 255, 255, 255]);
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

  test('a slide with a pattern or a shadow is a picture in the pdf, because viewers draw those differently; its words stay words', async () => {
    const slide = (style: string, ground = '') => page(`<div data-vb-page="p1" style="width:1080px;height:1350px"><div style="position:absolute;inset:0;${ground}"></div><h1 style="font-size:90px;${style}">Words</h1></div>`);
    const dots = `background:url(&quot;data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%"><defs><pattern id="p" width="20" height="20" patternUnits="userSpaceOnUse"><circle cx="4" cy="4" r="2"/></pattern></defs><rect width="100%" height="100%" fill="url(#p)"/></svg>')}&quot;) 0 0/100% 100% no-repeat`;
    const made = async (h: string) => { const pdf = (await m.pdf([h])).toString('latin1'); return { picture: pdf.includes('/DCTDecode'), pattern: /\/PatternType 1/.test(pdf), words: pdf.includes('/ToUnicode') }; };
    expect(await made(slide(''))).toEqual({ picture: false, pattern: false, words: true });
    expect(await made(slide('', dots))).toEqual({ picture: true, pattern: false, words: true });
    expect(await made(slide('text-shadow:4px 4px 8px #888'))).toEqual({ picture: true, pattern: false, words: true });
  });
});

test('a fixed-height box made for its tightly set lines is not cut off; a line too many, or hidden overflow, is', async () => {
  const box = (height: number, extra = '') => page(`<div data-vb-page="p1" style="width:1080px;height:1350px"><div data-vb-id="n1"><div data-vb-id="n2" style="height:${height}px;${extra}"><h1 data-vb-id="n3" style="font-size:96px;line-height:1.02">Passwords: one lane<br>per account</h1></div></div></div>`);
  const cut = async (h: string) => (await m.measure(h, 'p1')).nodes.find((n) => n.id === 'n2')!.clipped.y;
  expect(await cut(box(196))).toBeLessThan(1);
  expect(await cut(box(98))).toBeGreaterThan(90);
  expect(await cut(box(120, 'overflow:hidden'))).toBeGreaterThan(60);
});


describe('bare lines in place of writing', () => {
  const bare = async (inner: string) => (await m.measure(page(`<div data-vb-page="p1" style="position:relative;width:1080px;height:1350px"><svg data-vb-id="n1" viewBox="0 0 900 900" style="position:absolute;left:90px;top:200px;width:900px;height:900px">${inner}</svg></div>`), 'p1')).bareLines;
  const text = (y: number) => `<text data-vb-id="t${y}" x="104" y="${y}" font-size="30">14:02 Oven on</text>`;
  const LINES = '<path data-vb-id="n2" d="M100 100H400M100 160h260M100 220H380" stroke="#888" stroke-width="8"/>';

  test('strokes and thin bars under each other are named, with how many there are', async () => {
    // As in the paid runs: no fill="none", so the path counted as a filled shape at first.
    expect(await bare(LINES)).toEqual([{ id: 'n2', count: 3 }]);
    expect(await bare([100, 160, 220].map((y, i) => `<rect data-vb-id="r${i}" x="100" y="${y}" width="${300 - 40 * i}" height="12" rx="6" fill="#888"/>`).join(''))).toHaveLength(3);
  });
  test('not the lines somebody wrote on, a chart grid with bars, arrows, or rules across the slide', async () => {
    expect(await bare(LINES + text(150) + text(210))).toBeUndefined();
    expect(await bare(`${LINES}<rect data-vb-id="b" x="180" y="80" width="60" height="180" fill="#06c"/>`)).toBeUndefined();
    expect(await bare('<path data-vb-id="n2" d="M20 100H880M20 160H880M20 220H880" stroke="#888" stroke-width="8"/>')).toBeUndefined();
    expect(await bare('<defs><marker id="tip" viewBox="0 0 10 10"><path d="M0 0L10 5L0 10z"/></marker></defs><path data-vb-id="n2" d="M100 100H400" stroke="#888" marker-end="url(#tip)"/><path data-vb-id="n3" d="M100 160H400" stroke="#888" marker-end="url(#tip)"/>')).toBeUndefined();
  });
});

describe('lines through words', () => {
  const at = (x: number, y: number, w: number, h: number) => `position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px`;
  const through = async (line: string, text = '', extra = '') => {
    const r = await m.measure(page(`<div data-vb-page="p1" style="position:relative;width:1080px;height:1350px"><div data-vb-id="n1" style="position:absolute;inset:0">${line}
      <p data-vb-id="n2" style="position:absolute;left:100px;top:200px;width:880px;font-size:44px;line-height:1.2;text-align:center;${text}">Reuse it across accounts</p>${extra}</div></div>`), 'p1');
    return r.nodes.find((n) => n.id === 'n2')!.lineThrough;
  };
  const rail = (style = 'background:#f00') => `<div data-vb-id="n3" data-name="Rail" style="${at(538, 100, 4, 400)};${style}"></div>`;

  test('a rail or a straight SVG stroke through the middle of centred text is named', async () => {
    expect(await through(rail())).toBe('Rail');
    expect(await through(`<svg data-vb-id="n3" data-name="Connector" style="${at(500, 100, 80, 400)}" viewBox="0 0 80 400"><line x1="40" y1="0" x2="40" y2="400" stroke="#f00" stroke-width="4"/></svg>`)).toBe('Connector');
    expect(await through(`<div data-vb-id="n3" data-name="Track" style="${at(64, 225, 950, 4)};background:#f00"></div>`)).toBe('Track');
  });

  test('not when the line is invisible, beside the words, under them, as long as them, or behind a filled chip', async () => {
    expect(await through(rail('background:transparent'))).toBeUndefined();
    expect(await through(rail('background:#f00;opacity:.05'))).toBeUndefined();
    expect(await through(`<div data-vb-id="n3" style="${at(130, 100, 4, 400)};background:#f00"></div>`)).toBeUndefined();
    expect(await through(`<div data-vb-id="n3" style="${at(64, 254, 950, 3)};background:#f00"></div>`)).toBeUndefined();
    expect(await through(`<div data-vb-id="n3" style="${at(290, 225, 500, 4)};background:#f00"></div>`)).toBeUndefined();
    expect(await through(rail(), 'background:#fff')).toBeUndefined();
  });
});

test('an element reports a visible border and its vertical inset (padding plus border), for the hollow-panel check', async () => {
  const r = await m.measure(page(`<div data-vb-page="p1" style="width:1080px;height:1350px"><div data-vb-id="n1">
    <div data-vb-id="n2" style="border:2px solid #333;padding:40px 10px 24px"><p data-vb-id="t2">A</p></div>
    <div data-vb-id="n3" style="border:2px solid transparent;padding:0"><p data-vb-id="t3">B</p></div>
    <div data-vb-id="n4" style="border-top:0 solid #333"><p data-vb-id="t4">C</p></div>
  </div></div>`), 'p1');
  const at = (id: string) => r.nodes.find((n) => n.id === id)!;
  expect(at('n2')).toMatchObject({ bordered: true, inset: { top: 42, bottom: 26 } });
  expect(at('n3').bordered).toBeUndefined();
  expect(at('n3').inset).toEqual({ top: 2, bottom: 2 });
  expect(at('n4').bordered).toBeUndefined();
  expect(at('n4').inset).toBeUndefined();
  expect(() => PageMeasurementSchema.parse(r)).not.toThrow();
});

test('words over a diagram: the filled SVG shape under them is their background, and a connector that ends under it is no line through them (vb4 P3.2)', async () => {
  const svg = (inner: string) => `<svg data-vb-id="s" viewBox="0 0 600 400" style="position:absolute;left:0;top:0;width:600px;height:400px">${inner}</svg>`;
  const word = (id: string, left: number, top: number) => `<p data-vb-id="${id}" style="position:absolute;left:${left}px;top:${top}px;width:120px;margin:0;font-size:40px;line-height:40px;text-align:center;color:#FFFFFF">Ship</p>`;
  const html = `<!DOCTYPE html><body style="margin:0"><div data-vb-page="p1" style="position:relative;width:600px;height:400px"><div data-vb-id="r" style="position:absolute;inset:0">
    ${svg(`<defs><circle data-vb-id="d" cx="9" cy="9" r="9" fill="#FF0000"/></defs>
      <line data-vb-id="l" x1="0" y1="200" x2="600" y2="200" stroke="#FFC94A" stroke-width="6"/>
      <circle data-vb-id="c" cx="150" cy="200" r="90" fill="#17182B"/>
      <circle data-vb-id="o" cx="450" cy="200" r="90" fill="none" stroke="#17182B" stroke-width="4"/>
      <path data-vb-id="p" d="M10 10 L60 90" stroke="#17182B" fill="none"/>`)}
    ${word('a', 90, 180)}${word('b', 390, 180)}</div></div></body>`;
  const r = await m.measure(html, 'p1');
  const by = Object.fromEntries(r.nodes.map((n) => [n.id, n]));
  expect(by['a']).toMatchObject({ bgColor: '#17182B' });
  expect(by['a']).not.toHaveProperty('lineThrough');
  expect(by['b']!.bgColor).toBeNull(); // an outline is no background
  expect(by['b']).toHaveProperty('lineThrough');
  expect([by['c']!.drawn, by['o']!.drawn, by['p']!.drawn, by['l']!.drawn, by['d']!.drawn, by['r']!.drawn]).toEqual(['filled', 'outline', 'stroke', 'stroke', undefined, undefined]);
});
