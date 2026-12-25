import { expect, test } from 'vitest';
import { markOf, TABLE_STYLES, type TableData } from '../tables/data.ts';
import { tableSample } from '../tables/samples.ts';
import { blockTexts, validateBlockData } from '../registry.ts';
import { count, env } from '../testkit.ts';
import { table } from './table.ts';

const of = (cols: number, rows: number, cell = 'x'): TableData => ({ ...tableSample('plain'), columns: Array.from({ length: cols }, (_, i) => ({ id: `c${i}`, name: `C${i}` })), rows: Array.from({ length: rows }, (_, i) => ({ id: `r${i}`, cells: Array<string>(cols).fill(cell) })) });

test.each(TABLE_STYLES.map((s) => s.id))('%s draws one cell, sixty cells, empty and long ones', (style) => {
  for (const data of [tableSample(style), of(1, 1, ''), of(6, 10), of(6, 10, 'W'.repeat(80)), { ...of(3, 2), head: false, columns: of(3, 2).columns.map((c) => ({ ...c, strong: true as const, align: 'right' as const, width: 4 })) }]) {
    expect(validateBlockData('table', data, style)).toBeNull();
    const html = table.render(data, style, env());
    expect(html).not.toMatch(/NaN|undefined|null/);
    expect(count(html, 'data-vb-item')).toBe(data.rows.length);
  }
});
test('at most six columns and ten rows, never smaller than 22px', () => {
  expect(validateBlockData('table', of(7, 1))).toContain('columns');
  expect(validateBlockData('table', of(1, 11))).toContain('rows');
  expect(validateBlockData('table', { ...of(2, 2), size: 20 })).toContain('at least 22');
  expect(validateBlockData('table', { ...of(2, 2), rows: [{ id: 'r', cells: ['a'] }] })).toContain('needs 2 cells');
});
test('ticks and crosses are drawn and said', () => {
  expect(['✓', '✅', '✔️', '✗', '❌', 'ok ✓', ''].map(markOf)).toEqual(['yes', 'yes', 'yes', 'no', 'no', null, null]);
  const html = table.render(of(2, 1, '✓'), 'plain', env());
  expect(count(html, 'aria-label="Yes"')).toBe(2);
  expect(count(table.render(of(2, 1, 'No'), 'comparison', env()), 'aria-label="No"')).toBe(1);
  expect(table.render(of(2, 1, 'No'), 'plain', env())).not.toContain('aria-label');
  expect(blockTexts('table', of(2, 1, '✗'), 'plain')).toEqual(['C0', 'C1', 'no: no']);
});
test('words are escaped', () => expect(table.render(of(1, 1, '<img src=x>'), 'header', env())).not.toContain('<img'));
