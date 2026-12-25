import { describe, expect, test } from 'vitest';
import { contrastRatio, HAND_BLOCK_NAMES, BLOCK_NAMES, type Hex } from '@vb/schema';
import { CHART_KINDS, chartNotes, chartProblem, type ChartKind } from '../charts/kinds.ts';
import type { ChartData } from '../charts/data.ts';
import { partPaints } from '../charts/colors.ts';
import { chartSample } from '../charts/samples.ts';
import { blockDescriptionsForPrompt, blockTexts, validateBlockData } from '../registry.ts';
import { count, env } from '../testkit.ts';
import { chart, chartColors } from './chart.ts';

const make = (kind: ChartKind, rows: (number | null)[][], more: Partial<ChartData> = {}): ChartData => ({
  ...chartSample(kind), series: rows[0]!.map((_, i) => ({ id: `s${i}`, name: `Series ${i + 1}` })), items: rows.map((values, i) => ({ id: `r${i}`, label: `Row ${i + 1}`, values })), ...more,
});
const draw = (kind: ChartKind, data: ChartData, width?: number) => { expect(validateBlockData('chart', data, kind)).toBeNull(); return chart.render(data, kind, env(width ? { width } : {})); };
const heights = (html: string) => [...html.matchAll(/data-bar style="[^"]*?height:([\d.]+)px/g)].map((m) => Number(m[1]));
const widths = (html: string) => [...html.matchAll(/data-bar style="[^"]*?width:([\d.]+)%/g)].map((m) => Number(m[1]));
const sound = (html: string) => { expect(html).not.toMatch(/NaN|Infinity|undefined|null/); };

describe.each(CHART_KINDS.map((k) => k.id))('%s', (id) => {
  const kind = CHART_KINDS.find((k) => k.id === id)!;
  const [min, max] = kind.rows;
  const s = kind.series;
  const of = (n: number, f: (i: number, j: number) => number | null) => Array.from({ length: n }, (_, i) => Array.from({ length: s }, (_x, j) => f(i, j)));
  test('draws the smallest, the largest, zero, nothing and long names', () => {
    for (const data of [
      chartSample(id), make(id, of(min, () => 1)), make(id, of(max, (i, j) => (i + 1) * 10 ** (j + 2))), make(id, of(max, () => 0)), make(id, of(max, () => null)), make(id, of(max, () => 1e12), { of: 1e12 }), make(id, of(min, () => 0.0001)),
      { ...make(id, of(max, (i) => i)), items: make(id, of(max, (i) => i)).items.map((it) => ({ ...it, label: 'W'.repeat(40) })) },
    ]) for (const show of ['values', 'scale', 'none'] as const) for (const width of [240, 1000]) sound(draw(id, { ...data, show }, width));
  });
  test('a changed number changes the drawing', () => {
    const rows = of(Math.max(min, 2), (i, j) => 10 + i * 5 + j);
    const next = structuredClone(rows);
    next[0]![0] = 44;
    expect(draw(id, make(id, next, { show: 'none', of: 100 }))).not.toBe(draw(id, make(id, rows, { show: 'none', of: 100 })));
  });
  test('its limits are told in words', () => {
    expect(chartProblem(make(id, of(max, () => 1)), id)).toBeNull();
    if (max < 12) expect(chartProblem(make(id, of(max + 1, () => 1)), id)).toContain(`at most ${max}`);
    if (min > 1) expect(chartProblem(make(id, of(min - 1, () => 1)), id)).toContain(`at least ${min}`);
    const negative = validateBlockData('chart', make(id, of(Math.max(min, 2), (i) => (i ? 5 : -5))), id);
    if ('below' in kind) expect(negative).toBeNull(); else expect(negative).toContain('below zero');
  });
});

test('columns are as high as their numbers, also below zero', () => {
  const h = heights(draw('column', make('column', [[10], [20], [40]], { show: 'none' })));
  expect(h[1]! / h[0]!).toBeCloseTo(2, 1);
  expect(h[2]! / h[0]!).toBeCloseTo(4, 1);
  const both = heights(draw('column', make('column', [[-10], [20], [null], [0]], { show: 'none' })));
  expect(both).toHaveLength(3);
  expect(both[1]! / both[0]!).toBeCloseTo(2, 1);
  expect(both[2]).toBe(0);
});

test('shares are drawn against the whole and never past it', () => {
  expect(widths(draw('progress', make('progress', [[10], [50], [300]], { of: 200 })))).toEqual([5, 25, 100]);
  expect(chartNotes(make('progress', [[300]], { of: 200 }), 'progress').join()).toContain('larger than the whole');
  expect(widths(draw('progress', make('progress', [[10], [40]], { longest: true })))).toEqual([25, 100]);
  expect(chartNotes(make('progress', [[300]], { longest: true }), 'progress')).toEqual([]);
  const people = (v: number, of: number) => draw('people', make('people', [[v]], { of }));
  expect(count(people(7, 10), 'viewBox="0 22 188 268"')).toBe(10);
  expect(count(people(3, 5), 'viewBox="0 22 188 268"')).toBe(5);
  expect(people(3, 8)).toContain('3 of 8');
});

test('several rows and names are told apart without colour', () => {
  const lines = draw('lines', make('lines', [[1, 2, 3, 4], [2, 3, 4, 5]]));
  expect(new Set([...lines.matchAll(/stroke-dasharray="([^"]+)"/g)].map((m) => m[1])).size).toBe(3);
  for (let i = 1; i <= 4; i++) expect(lines).toContain(`Series ${i}`);
  const grouped = draw('grouped', make('grouped', [[1, 2, 3]]));
  expect(grouped).toContain('repeating-linear-gradient');
  expect(grouped).toContain('radial-gradient');
});

test('a missing number is a gap in a line, not a zero', () => {
  const html = draw('line', make('line', [[1], [2], [null], [4], [5]], { show: 'none' }));
  expect(count(html, '<path')).toBe(2);
  expect(count(html, 'data-dot')).toBe(4);
});

test('what a kind does not show is kept and told', () => {
  const data = make('lines', [[1, 2], [3, 4]]);
  expect(chartProblem(data, 'column')).toBeNull();
  expect(chartNotes(data, 'column').join()).toContain('first number column only');
  expect(chartNotes(data, 'ring')).toHaveLength(2);
  expect(chartNotes(make('pie', [[50], [30]], { unit: '%' }), 'pie').join()).toContain('80%');
});

test('words are escaped, and the unit stands where it was put', () => {
  const html = draw('column', { ...make('column', [[-12]], { unit: '$', before: true, note: '<b>&' }), items: [{ id: 'r', label: '<script>', values: [-12] }] });
  expect(html).not.toContain('<script>');
  expect(html).not.toContain('<b>');
  expect(html).toContain('−$12');
});

test('parts have colours that can be seen and told apart, on light and dark', () => {
  for (const [bg, ink] of [['#FFFFFF', '#111111'], ['#0B1220', '#E6EDF7'], ['#D9482B', '#FFFFFF']] as [Hex, Hex][]) for (const accent of ['#FFFFFF', '#D9482B', '#F5B841', '#111111'] as Hex[]) {
    const paints = partPaints(6, { tokens: { bg, ink, accent, accent2: '#1F6F78' }, palette: ['$accent', '$accent2'] });
    expect(new Set(paints.map((p) => p.hex)).size, `${bg} ${accent}`).toBeGreaterThanOrEqual(5);
    for (const p of paints) expect(contrastRatio(p.hex, bg), `${p.hex} on ${bg}`).toBeGreaterThan(1.2);
  }
  const data = { ...chartSample('column'), series: [{ id: 's1', name: '', color: '#123456' as const }] };
  expect(chartColors(data, 'column', env())[0]).toMatchObject({ path: 'series.0.color', hex: '#123456', own: true });
  expect(draw('column', data)).toContain('#123456');
});

test('a claim check reads what is drawn, not the settings', () => {
  expect(blockTexts('chart', make('ring', [[72], [10]], { unit: '%' }), 'ring')).toEqual(['Row 1: 72%']);
  expect(blockTexts('chart', make('grouped', [[1, 2]]), 'grouped')).toEqual(['Row 1: Series 1 1, Series 2 2']);
  expect(blockTexts('barChart', {}, 'vertical')).toBeNull();
});

test('the agents are not told about charts and tables yet', () => {
  for (const name of HAND_BLOCK_NAMES) { expect(BLOCK_NAMES).not.toContain(name); expect(blockDescriptionsForPrompt()).not.toMatch(new RegExp(`^\\W*${name}\\b`, 'm')); }
});

test('numbers that do not belong to a column are refused', () => {
  const data = chartSample('column');
  expect(validateBlockData('chart', { ...data, items: [{ id: 'r', label: '', values: [1, 2] }] })).toContain('needs 1 numbers');
  expect(validateBlockData('chart', { ...data, of: 0 })).toContain('more than zero');
  expect(validateBlockData('chart', { ...data, size: 21 })).toContain('at least 22');
});
