import type { ChartData } from './data.ts';

/**
 * The kinds of charts. All of them draw the same numbers, so a chart can change its kind and keep them. `rows` is how many a
 * reader can still tell apart on a phone; `series` how many numbers a row can have. `one`: only the first row is drawn.
 * `whole`: the number is a share of `of`.
 */
export const CHART_KINDS = [
  { id: 'column', name: 'Columns', rows: [1, 8], series: 1, below: true },
  { id: 'row', name: 'Rows', rows: [1, 8], series: 1, below: true },
  { id: 'grouped', name: 'Grouped columns', rows: [1, 6], series: 3, below: true },
  { id: 'line', name: 'Line', rows: [2, 12], series: 1, below: true },
  { id: 'lines', name: 'Several lines', rows: [2, 12], series: 4, below: true },
  { id: 'area', name: 'Area', rows: [2, 12], series: 1, below: true },
  { id: 'pie', name: 'Pie', rows: [2, 6], series: 1 },
  { id: 'donut', name: 'Donut', rows: [2, 6], series: 1 },
  { id: 'ring', name: 'Progress ring', rows: [1, 12], series: 1, one: true, whole: true },
  { id: 'progress', name: 'Progress bars', rows: [1, 8], series: 1, whole: true },
  { id: 'gauge', name: 'Gauge', rows: [1, 12], series: 1, one: true, whole: true },
  { id: 'people', name: 'People', rows: [1, 12], series: 1, one: true, whole: true },
] as const satisfies readonly { id: string; name: string; rows: readonly [number, number]; series: number; below?: true; one?: true; whole?: true }[];
export type ChartKind = (typeof CHART_KINDS)[number]['id'];
export type ChartKindInfo = { id: ChartKind; name: string; rows: readonly [number, number]; series: number; below?: true; one?: true; whole?: true };

export const chartKind = (id: string): ChartKindInfo | undefined => CHART_KINDS.find((k) => k.id === id);

/** What of the numbers this kind draws. The others are kept for another kind. */
export function drawnRows(data: ChartData, kind: ChartKindInfo): ChartData['items'] {
  const items = kind.one ? data.items.slice(0, 1) : data.items;
  return items.map((it) => ({ ...it, values: it.values.slice(0, kind.series) }));
}

/** Why this kind cannot draw these numbers, in words for the user, or null. */
export function chartProblem(data: ChartData, id: string): string | null {
  const kind = chartKind(id);
  if (!kind) return null;
  const n = data.items.length;
  const [min, max] = kind.rows;
  if (n < min) return `${kind.name}: at least ${min} rows are needed`;
  if (n > max) return `${kind.name}: at most ${max} rows can be read on a phone`;
  if (kind.series > 1 && data.series.length > kind.series) return `${kind.name}: at most ${kind.series} number columns`;
  if (!kind.below && drawnRows(data, kind).some((it) => it.values.some((v) => v !== null && v < 0))) return `${kind.name}: numbers below zero cannot be drawn`;
  return null;
}

/** So many columns can carry their numbers; with more of them a scale at the side takes over. */
export const NUMBERED_BARS = 8;
export const barCount = (data: ChartData, kind: ChartKindInfo) => drawnRows(data, kind).reduce((n, it) => n + it.values.length, 0);

/** What the user should know about the chart as it is drawn now. */
export function chartNotes(data: ChartData, id: string): string[] {
  const kind = chartKind(id);
  if (!kind) return [];
  const out: string[] = [];
  const rows = drawnRows(data, kind);
  const values = rows.flatMap((it) => it.values).filter((v): v is number => v !== null);
  if (kind.one && data.items.length > 1) out.push('This kind shows the first row only. The others are kept for other kinds.');
  if (data.series.length > kind.series) out.push('This kind shows the first number column only. The others are kept for other kinds.');
  if (kind.whole && !(id === 'progress' && data.longest) && values.some((v) => v > data.of)) out.push('A number is larger than the whole, so it is drawn as full. Change the number or “Out of”.');
  if (id === 'pie' || id === 'donut') {
    const sum = values.reduce((a, b) => a + b, 0);
    if (data.unit.trim() === '%' && Math.abs(sum - 100) > 0.5) out.push(`The parts add up to ${Math.round(sum * 10) / 10}%, not 100%.`);
    if (sum === 0) out.push('All parts are zero, so there is nothing to draw yet.');
  }
  if (id === 'grouped' && data.show === 'values' && barCount(data, kind) > NUMBERED_BARS) out.push(`Numbers fit on up to ${NUMBERED_BARS} columns. With more, the scale is shown instead.`);
  if ((id === 'column' || id === 'grouped') && rows.length > 4 && rows.some((it) => it.label.split(/\s+/).some((w) => w.length > 72 / rows.length))) out.push('A name is too long to stand under its column in one piece. “Rows” has more room for names.');
  if ((id === 'line' || id === 'lines') && data.zero === false) out.push('The scale does not start at zero, so changes look larger than they are.');
  return out;
}
