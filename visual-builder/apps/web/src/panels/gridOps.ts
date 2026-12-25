import { CHART_SERIES_MAX, chartKind, readNumber, TABLE_COLUMNS_MAX, TABLE_ROWS_MAX, type ChartData, type TableData } from '@vb/blocks';

/** What the small tables for numbers and words do to the data of a chart or a table. Nothing here knows the screen. */

/** Cells copied in Excel, Google Sheets, Numbers or Word: tabs between columns, lines between rows, quotes around both. */
export function parsePaste(text: string): string[][] {
  const rows: string[][] = [[]];
  let cell = '';
  let quoted = false;
  const s = text.replace(/\r\n?/g, '\n').replace(/\n+$/, '');
  const tabs = s.includes('\t');
  const end = () => { rows.at(-1)!.push(cell.replace(/\s*\n\s*/g, ' ').trim()); cell = ''; };
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (quoted) { if (c !== '"') cell += c; else if (s[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    // Quotes mean something only around a whole cell, as a sheet writes them; a sentence may begin with one too.
    else if (c === '"' && cell === '' && closes(s, i, tabs)) quoted = true;
    else if (c === '\t') end();
    else if (c === '\n') { end(); rows.push([]); } else cell += c;
  }
  end();
  return rows;
}
function closes(s: string, from: number, tabs: boolean): boolean {
  for (let i = from + 1; i < s.length; i++) {
    if (s[i] !== '"') continue;
    if (s[i + 1] === '"') { i++; continue; }
    return i + 1 === s.length ? tabs || s.slice(from + 1, i).includes('\n') : s[i + 1] === '\t' || s[i + 1] === '\n';
  }
  return false;
}

export type Pasted<T> = { data: T; /** What did not fit, in words for the user. */ left: string | null };
const list = (parts: (string | null)[]) => parts.filter(Boolean).join(' ') || null;
const some = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

// ── Charts ───────────────────────────────────────────────────────────────────────────────────────────────────────────

export const newRow = (data: ChartData, id: string): ChartData['items'][number] => ({ id, label: '', values: data.series.map(() => null) });
export const seriesMost = (design: string): number => Math.min(CHART_SERIES_MAX, chartKind(design)?.series ?? 1);

export function addSeries(data: ChartData, id: string): ChartData {
  return { ...data, series: [...data.series, { id, name: `Numbers ${data.series.length + 1}` }], items: data.items.map((it) => ({ ...it, values: [...it.values, null] })) };
}
export function removeSeries(data: ChartData, at: number): ChartData {
  return { ...data, series: data.series.filter((_, i) => i !== at), items: data.items.map((it) => ({ ...it, values: it.values.filter((_, i) => i !== at) })) };
}

/** Cells put in from a place on: column 0 are the names of the rows. A first line of words over numbers names the number columns. */
export function pasteChart(was: ChartData, design: string, at: { row: number; col: number }, cells: string[][], newId: () => string): Pasted<ChartData> {
  let data = structuredClone(was);
  const [rowsMost, colsMost] = [chartKind(design)!.rows[1], Math.max(data.series.length, seriesMost(design))];
  const numeric = (r: string[]) => r.slice(at.col === 0 ? 1 : 0);
  const [first, second] = cells;
  const headed = at.row === 0 && cells.length > 1 && numeric(first!).some((c) => c !== '') && numeric(first!).every((c) => c === '' || readNumber(c) === undefined) && numeric(second!).some((c) => typeof readNumber(c) === 'number');
  const rows = headed ? cells.slice(1) : cells;
  const wide = Math.max(...cells.map((r) => r.length)) + at.col - 1;
  while (data.series.length < Math.min(wide, colsMost)) data = addSeries(data, newId());
  while (data.items.length < Math.min(at.row + rows.length, Math.max(rowsMost, was.items.length))) data.items.push(newRow(data, newId()));
  if (headed) first!.forEach((c, i) => { const s = data.series[at.col + i - 1]; if (s && c) s.name = c.slice(0, 24); });
  let refused = 0;
  rows.forEach((r, y) => {
    const it = data.items[at.row + y];
    if (it) r.forEach((c, x) => {
      const col = at.col + x;
      if (col === 0) it.label = c.slice(0, 40);
      else if (col <= data.series.length) { const n = readNumber(c); if (n === undefined) refused++; else it.values[col - 1] = n; }
    });
  });
  const [moreRows, moreCols] = [at.row + rows.length - data.items.length, wide - data.series.length];
  return { data, left: list([
    moreRows > 0 ? `${some(moreRows, 'row')} did not fit: this kind shows at most ${rowsMost}.` : null,
    moreCols > 0 ? `${some(moreCols, 'column')} did not fit: this kind shows at most ${colsMost} of numbers.` : null,
    refused ? `${some(refused, 'cell')} held no number and stayed as ${refused === 1 ? 'it was' : 'they were'}.` : null,
  ]) };
}

// ── Tables ───────────────────────────────────────────────────────────────────────────────────────────────────────────

export const newCells = (data: TableData): string[] => data.columns.map(() => '');
/** A new column stands after the one at `after`. */
export function addColumn(data: TableData, id: string, after = data.columns.length - 1): TableData {
  const put = <T>(all: T[], x: T): T[] => [...all.slice(0, after + 1), x, ...all.slice(after + 1)];
  return { ...data, columns: put(data.columns, { id, name: data.head ? `Column ${data.columns.length + 1}` : '' }), rows: data.rows.map((r) => ({ ...r, cells: put(r.cells, '') })) };
}
export function removeColumn(data: TableData, at: number): TableData {
  return { ...data, columns: data.columns.filter((_, i) => i !== at), rows: data.rows.map((r) => ({ ...r, cells: r.cells.filter((_, i) => i !== at) })) };
}
export function moveColumn(data: TableData, at: number, by: 1 | -1): TableData {
  const swap = <T>(all: T[]): T[] => { const out = [...all]; [out[at], out[at + by]] = [out[at + by]!, out[at]!]; return out; };
  if (!data.columns[at + by]) return data;
  return { ...data, columns: swap(data.columns), rows: data.rows.map((r) => ({ ...r, cells: swap(r.cells) })) };
}

/** Row -1 is the header. */
export function pasteTable(was: TableData, at: { row: number; col: number }, cells: string[][], newId: () => string): Pasted<TableData> {
  let data = structuredClone(was);
  const [wide, high] = [at.col + Math.max(...cells.map((r) => r.length)), at.row + cells.length];
  while (data.columns.length < Math.min(wide, TABLE_COLUMNS_MAX)) data = addColumn(data, newId());
  while (data.rows.length < Math.min(high, TABLE_ROWS_MAX)) data.rows.push({ id: newId(), cells: newCells(data) });
  cells.forEach((r, y) => r.forEach((c, x) => {
    const [row, col] = [at.row + y, at.col + x];
    if (col >= data.columns.length) return;
    if (row < 0) data.columns[col]!.name = c.slice(0, 40);
    else if (data.rows[row]) data.rows[row]!.cells[col] = c.slice(0, 80);
  }));
  const [moreRows, moreCols] = [high - data.rows.length, wide - data.columns.length];
  return { data, left: list([
    moreRows > 0 ? `${some(moreRows, 'row')} did not fit: a table has at most ${TABLE_ROWS_MAX}.` : null,
    moreCols > 0 ? `${some(moreCols, 'column')} did not fit: a table has at most ${TABLE_COLUMNS_MAX}.` : null,
  ]) };
}
