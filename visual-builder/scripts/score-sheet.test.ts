import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { JSDOM } from 'jsdom';
import { afterEach, expect, test } from 'vitest';
import { COMPOSITION_FAMILIES } from '@vb/schema';
import { writeFakeReport } from './score-fixtures.ts';
import { scoreSheetCli } from './score-sheet.ts';

const dirs: string[] = [];
const temp = async () => { const d = await mkdtemp(join(tmpdir(), 'vb-sheet-')); dirs.push(d); return d; };
afterEach(async () => { for (const d of dirs.splice(0)) await rm(d, { recursive: true, force: true }); });
const NOW = () => new Date('2026-12-20T10:00:00.000Z');

async function oneReport() {
  const root = await temp();
  const dir = join(root, '2026-12-20-v3-baseline');
  await writeFakeReport(dir, 'v3-baseline', { R1: { first: 50000, all: 90000, usd: 0.02 }, R10: { first: 70000, all: 120000, usd: 0.05 } });
  return { root, dir };
}
const dataOf = (html: string) => JSON.parse(/<script type="application\/json" id="sheet-data">([\s\S]*?)<\/script>/.exec(html)![1]!);

test('one report: the sheet goes into its folder; every concept under a random id, every page copied under that id', async () => {
  const { dir } = await oneReport();
  const lines: string[] = [];
  expect(await scoreSheetCli([dir, '--seed', '7'], { print: (l) => lines.push(l), now: NOW })).toBe(0);
  expect(lines[0]).toBe(`Sheet: ${join(dir, 'sheet.html')} (6 concepts, seed 7)`);
  const html = await readFile(join(dir, 'sheet.html'), 'utf8');
  const data = dataOf(html);
  const key = JSON.parse(await readFile(join(dir, 'key.json'), 'utf8'));
  expect(data.items).toHaveLength(6);
  expect(Object.keys(key.items).sort()).toEqual(data.items.map((i: { id: string }) => i.id).sort());
  expect(key).toMatchObject({ version: 1, seed: 7, sheetId: data.sheetId, reports: [{ label: 'v3-baseline', dir }] });
  const carousel = data.items.find((i: { pages: string[] }) => i.pages.length === 5);
  expect(carousel).toMatchObject({ platform: 'linkedin', format: 'carousel, 5 pages', input: 'Notes: five steps </script><b>' });
  expect(carousel.pages).toEqual([1, 2, 3, 4, 5].map((n) => `sheet-renders/${carousel.id}-p${n}.png`));
  expect((await readdir(join(dir, 'sheet-renders'))).length).toBe(3 * 5 + 3);
  expect(data.families.map((f: { id: string }) => f.id)).toEqual([...COMPOSITION_FAMILIES]);
});

test('the sheet is blind: no label, scenario, run, project, concept id, idea or headline; the input cannot close the script', async () => {
  const { dir } = await oneReport();
  await scoreSheetCli([dir, '--seed', '7'], { print: () => {}, now: NOW });
  const html = await readFile(join(dir, 'sheet.html'), 'utf8');
  for (const leak of ['v3-baseline', 'R10', 'R1/', '-run', 'p-v3', '"c1"', 'idea c1', 'headline c1', 'ready', 'renders/R']) expect(html, leak).not.toContain(leak);
  expect(html.match(/<\/script>/g)).toHaveLength(2);
});

test('the order is shuffled by the seed: the same seed gives the same sheet, another seed another order', async () => {
  const { dir } = await oneReport();
  const order = async (seed: string) => {
    await scoreSheetCli([dir, '--seed', seed], { print: () => {}, now: NOW });
    const data = dataOf(await readFile(join(dir, 'sheet.html'), 'utf8'));
    const key = JSON.parse(await readFile(join(dir, 'key.json'), 'utf8'));
    return data.items.map((i: { id: string }) => key.items[i.id].key).join(' ');
  };
  const a = await order('7');
  expect(await order('7')).toBe(a);
  const others: string[] = [];
  for (const s of ['8', '9', '10']) others.push(await order(s));
  expect(others.some((o) => o !== a)).toBe(true);
  expect(a).not.toBe('R1/1/c1 R1/1/c2 R1/1/c3 R10/1/c1 R10/1/c2 R10/1/c3');
});

test('two reports mix into one sheet (compare labels blind); same labels are told apart by folder', async () => {
  const root = await temp();
  await writeFakeReport(join(root, 'a'), 'v3-baseline', { R1: { first: 1, all: 2, usd: 0.01 } });
  await writeFakeReport(join(root, 'b'), 'v4-p2', { R1: { first: 1, all: 2, usd: 0.01 } });
  const lines: string[] = [];
  expect(await scoreSheetCli([join(root, 'a'), join(root, 'b'), '--seed', '3'], { print: (l) => lines.push(l), now: NOW, workspace: root })).toBe(0);
  const out = join(root, 'reports', '2026-12-20-sheet-v3-baseline-vs-v4-p2');
  const key = JSON.parse(await readFile(join(out, 'key.json'), 'utf8'));
  expect(Object.values(key.items).map((k) => (k as { label: string }).label).sort()).toEqual(['v3-baseline', 'v3-baseline', 'v3-baseline', 'v4-p2', 'v4-p2', 'v4-p2']);
  await writeFakeReport(join(root, 'c'), 'v3-baseline', { R1: { first: 1, all: 2, usd: 0.01 } });
  await scoreSheetCli([join(root, 'a'), join(root, 'c'), '--out', join(root, 'same')], { print: () => {}, now: NOW });
  const same = JSON.parse(await readFile(join(root, 'same', 'key.json'), 'utf8'));
  expect(same.reports.map((r: { label: string }) => r.label)).toEqual(['v3-baseline (a)', 'v3-baseline (c)']);
});

test('usage errors: no folder, no report, a bad seed', async () => {
  const lines: string[] = [];
  expect(await scoreSheetCli([], { print: (l) => lines.push(l) })).toBe(2);
  expect(await scoreSheetCli([await temp()], { print: (l) => lines.push(l) })).toBe(2);
  expect(await scoreSheetCli(['x', '--seed', 'abc'], { print: (l) => lines.push(l) })).toBe(2);
  expect(lines.join('\n')).toMatch(/No batch report/);
});

test('the page: buttons and keys score the selected card, scores autosave and come back after a reload, the download holds every id', async () => {
  const { dir } = await oneReport();
  await scoreSheetCli([dir, '--seed', '7'], { print: () => {}, now: NOW });
  const html = await readFile(join(dir, 'sheet.html'), 'utf8');
  const open = (storage?: string) => {
    const dom = new JSDOM(html, { runScripts: 'dangerously', url: 'http://localhost/sheet.html', beforeParse(w) {
      if (storage) w.localStorage.setItem(...(JSON.parse(storage) as [string, string]));
      (w.HTMLElement.prototype as unknown as { scrollIntoView: () => void }).scrollIntoView = () => {};
    } });
    return dom.window;
  };
  const w = open();
  const doc = w.document;
  const cards = [...doc.querySelectorAll<HTMLElement>('.card')];
  expect(cards).toHaveLength(6);
  expect(doc.getElementById('progress')!.textContent).toBe('0 of 6 scored');
  const first = cards[0]!;
  const id = first.dataset.id!;
  first.querySelector<HTMLButtonElement>('[data-q="4"]')!.click();
  first.querySelector<HTMLButtonElement>('[data-p="yes"]')!.click();
  const select = first.querySelector<HTMLSelectElement>('[data-f]')!;
  select.value = 'split';
  select.dispatchEvent(new w.Event('change', { bubbles: true }));
  expect(first.classList.contains('complete')).toBe(true);
  expect(first.classList.contains('started')).toBe(false);
  expect(first.querySelector('.qlabel')!.textContent).toBe('good');
  expect(doc.getElementById('progress')!.textContent).toBe('1 of 6 scored');
  // Keys act on the selected card: j moves to the next one.
  doc.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'j', bubbles: true }));
  doc.dispatchEvent(new w.KeyboardEvent('keydown', { key: '2', bubbles: true }));
  doc.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'n', bubbles: true }));
  const second = cards[1]!.dataset.id!;
  expect(cards[1]!.classList.contains('started')).toBe(true);
  expect(doc.getElementById('progress')!.textContent).toBe('1 of 6 scored · 1 need a family or answer');
  const json = (w as unknown as { scoreSheet: { toJson(): { sheetId: string; scores: Record<string, unknown> } } }).scoreSheet.toJson();
  expect(Object.keys(json.scores).sort()).toEqual(cards.map((c) => c.dataset.id).sort());
  expect(json.scores[id]).toEqual({ quality: 4, postable: true, family: 'split', note: '' });
  expect(json.scores[second]).toEqual({ quality: 2, postable: false, family: null, note: '' });
  // A reload restores from localStorage.
  const key = `vb-score-${json.sheetId}`;
  const again = open(JSON.stringify([key, w.localStorage.getItem(key)]));
  const back = (again as unknown as { scoreSheet: { toJson(): { scores: Record<string, unknown> } } }).scoreSheet.toJson();
  expect(back.scores[id]).toEqual({ quality: 4, postable: true, family: 'split', note: '' });
  expect(again.document.getElementById('progress')!.textContent).toBe('1 of 6 scored · 1 need a family or answer');
});

test('--samples: plain pictures make a blind calibration sheet; the score report lists every sample by its name', async () => {
  const { writeFile, mkdir } = await import('node:fs/promises');
  const { scoreReportCli } = await import('./score-report.ts');
  const root = await temp();
  const pics = join(root, 'design-samples');
  await mkdir(pics);
  for (const f of ['T1.jpeg', 'T2.webp', 'T10.gif', 'notes.pdf']) await writeFile(join(pics, f), `bytes of ${f}`);
  const out = join(root, 'sheet');
  const lines: string[] = [];
  // A folder gives its pictures (not the PDF); a file can be named too.
  expect(await scoreSheetCli(['--samples', pics, '--out', out, '--seed', '3'], { print: (l) => lines.push(l), now: NOW })).toBe(0);
  expect(lines[0]).toBe(`Sheet: ${join(out, 'sheet.html')} (3 samples, seed 3)`);
  const html = await readFile(join(out, 'sheet.html'), 'utf8');
  const data = dataOf(html);
  const key = JSON.parse(await readFile(join(out, 'key.json'), 'utf8'));
  // Blind: the file names stay in the key; a picture keeps its type.
  for (const leak of ['T1', 'T2', 'T10', 'design-samples']) expect(html, leak).not.toContain(leak);
  expect(data.items.map((i: { pages: string[] }) => i.pages[0]!.split('.').at(-1)).sort()).toEqual(['gif', 'jpeg', 'webp']);
  expect(Object.values(key.items).map((k) => (k as { scenarioId: string }).scenarioId).sort()).toEqual(['T1', 'T10', 'T2']);
  for (const i of data.items as { id: string; pages: string[] }[]) {
    expect(await readFile(join(out, i.pages[0]!), 'utf8')).toBe(`bytes of ${key.items[i.id].key}`);
  }
  // The sample's card has no empty input box, and odd-sized pictures keep their shape.
  const page = new JSDOM(html, { runScripts: 'dangerously' });
  expect(page.window.document.querySelectorAll('.card')).toHaveLength(3);
  expect(page.window.document.querySelector('.card details')).toBeNull();
  expect(html).toContain('object-fit:contain');

  const scores = Object.fromEntries(Object.entries(key.items).map(([id, k]) => [id, { quality: (k as { scenarioId: string }).scenarioId === 'T2' ? 5 : 4, postable: true, family: null, note: '' }]));
  await writeFile(join(out, 'scores.json'), JSON.stringify({ version: 1, sheetId: key.sheetId, savedAt: 'now', scores }));
  const report: string[] = [];
  expect(await scoreReportCli([out], { print: (l) => report.push(l) })).toBe(0);
  const md = report.join('\n');
  expect(md).toContain('| Average quality (1–5) | 4.33 ✓ | ≥ 4.0 |');
  for (const row of ['| T1 | 4.0 · 1/1 · – |', '| T2 | 5.0 · 1/1 · – |', '| T10 | 4.0 · 1/1 · – |']) expect(md).toContain(row);
  expect(md).not.toContain('Note: no report.json');

  expect(await scoreSheetCli(['--samples', join(pics, 'notes.pdf'), '--out', out], { print: () => {}, now: NOW })).toBe(2);
  expect(await scoreSheetCli(['--samples', join(pics, 'T1.jpeg'), join(pics, 'T1.jpeg'), '--out', out], { print: () => {}, now: NOW })).toBe(2);
});
