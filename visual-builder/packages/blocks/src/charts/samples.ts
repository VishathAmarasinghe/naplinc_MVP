import type { ChartData } from './data.ts';
import type { ChartKind } from './kinds.ts';

/** Numbers a new chart starts with. They are examples, and the panel says so. */

const base: Omit<ChartData, 'series' | 'items'> = { unit: '', of: 100, show: 'values', middle: null, note: null, height: 460, size: 28, corners: 10 };
const make = (rows: [string, ...(number | null)[]][], more: Partial<ChartData> = {}, names: string[] = ['Number']): ChartData => ({
  ...base, series: names.map((name, i) => ({ id: `s${i + 1}`, name })), items: rows.map(([label, ...values], i) => ({ id: `r${i + 1}`, label, values })), ...more,
});

const SAMPLES: Record<ChartKind, () => ChartData> = {
  column: () => make([['Mon', 12], ['Tue', 19], ['Wed', 31], ['Thu', 24], ['Fri', 38]]),
  row: () => make([['Finding the idea', 41], ['The first line', 23], ['Editing', 17], ['The draft', 12]], { unit: '%', height: 400 }),
  grouped: () => make([['Spring', 24, 31], ['Summer', 18, 36], ['Autumn', 29, 44]], {}, ['Last year', 'This year']),
  line: () => make([['Jan', 12], ['Feb', 14], ['Mar', 13], ['Apr', 26], ['May', 37], ['Jun', 48]]),
  lines: () => make([['Jan', 12, 20], ['Feb', 18, 21], ['Mar', 25, 19], ['Apr', 31, 23], ['May', 44, 22]], { show: 'scale' }, ['Stories', 'News']),
  area: () => make([['Jan', 12], ['Feb', 14], ['Mar', 13], ['Apr', 26], ['May', 37], ['Jun', 48]], { show: 'scale' }),
  pie: () => make([['Teach', 50], ['Tell', 30], ['Offer', 20]], { unit: '%', height: 440 }),
  donut: () => make([['Teach', 50], ['Tell', 30], ['Offer', 20]], { unit: '%', middle: 'Ten posts', height: 440 }),
  ring: () => make([['of readers stop here', 72]], { unit: '%', height: 400 }),
  progress: () => make([['Research', 90], ['Outline', 72], ['Draft', 55], ['Edit', 34]], { unit: '%', height: 400 }),
  gauge: () => make([['of readers stop here', 72]], { unit: '%', height: 380 }),
  people: () => make([['founders write alone', 7]], { of: 10, height: 460 }),
};
export const chartSample = (kind: ChartKind): ChartData => SAMPLES[kind]();
