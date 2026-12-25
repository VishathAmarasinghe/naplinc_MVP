import { expect, test } from 'vitest';
import { chartSample, tableSample, validateBlockData } from '@vb/blocks';
import { addColumn, addSeries, moveColumn, parsePaste, pasteChart, pasteTable, removeColumn, removeSeries } from './gridOps.ts';

const ids = () => { let n = 90; return () => `i${n++}`; };

test('cells from a sheet are read, with quotes around tabs and lines', () => {
  expect(parsePaste('a\tb\r\n1\t2\r\n')).toEqual([['a', 'b'], ['1', '2']]);
  expect(parsePaste('"two\nlines"\t"say ""hi"""\nx\ty')).toEqual([['two lines', 'say "hi"'], ['x', 'y']]);
  expect(parsePaste('"Quote" he said\nnext')).toEqual([['"Quote" he said'], ['next']]);
  expect(parsePaste('a\t\tb')).toEqual([['a', '', 'b']]);
});

test('pasted numbers make rows and columns, and a header names the columns', () => {
  const { data, left } = pasteChart(chartSample('grouped'), 'grouped', { row: 0, col: 0 }, parsePaste('Month\tA\tB\tC\nJan\t1,200\t3,5\t\nFeb\t2\tx\t4\nMar\t1\t1\t1\nApr\t1\t1\t1'), ids());
  expect(data.series.map((s) => s.name)).toEqual(['A', 'B', 'C']);
  expect(data.items.map((i) => [i.label, ...i.values])).toEqual([['Jan', 1200, 3.5, null], ['Feb', 2, 36, 4], ['Mar', 1, 1, 1], ['Apr', 1, 1, 1]]);
  expect(left).toBe('1 cell held no number and stayed as it was.');
  expect(validateBlockData('chart', data, 'grouped')).toBeNull();
});
test('what does not fit is told', () => {
  const { data, left } = pasteChart(chartSample('pie'), 'pie', { row: 0, col: 0 }, Array.from({ length: 9 }, (_, i) => [`r${i}`, '1', '2']), ids());
  expect(data.items).toHaveLength(6);
  expect(data.series).toHaveLength(1);
  expect(left).toContain('3 rows did not fit');
  expect(left).toContain('1 column did not fit');
  const t = pasteTable(tableSample('plain'), { row: 0, col: 1 }, Array.from({ length: 12 }, () => Array<string>(7).fill('c')), ids());
  expect([t.data.columns.length, t.data.rows.length]).toEqual([6, 10]);
  expect(t.left).toContain('2 rows');
  expect(validateBlockData('table', t.data)).toBeNull();
  expect(pasteTable(tableSample('plain'), { row: -1, col: 0 }, [['H'], ['one']], ids()).data).toMatchObject({ columns: [{ name: 'H' }, {}, {}], rows: [{ cells: ['one', 'Everyone', '20 min'] }, {}, {}, {}] });
});
test('columns come, go and change places with their cells', () => {
  const c = chartSample('grouped');
  expect(removeSeries(addSeries(c, 'i1'), 2)).toEqual(c);
  const t = tableSample('plain');
  expect(removeColumn(addColumn(t, 'i1', 0), 1)).toEqual(t);
  expect(addColumn(t, 'i1', 0).rows[0]!.cells).toEqual(['Collect ideas', '', 'Everyone', '20 min']);
  expect(moveColumn(t, 0, 1).rows[0]!.cells).toEqual(['Everyone', 'Collect ideas', '20 min']);
  expect(moveColumn(t, 0, -1)).toBe(t);
});
