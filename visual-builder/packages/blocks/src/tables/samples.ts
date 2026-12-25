import type { TableData, TableStyle } from './data.ts';
import { CROSS as N, TICK as Y } from './data.ts';

/** Words a new table starts with. */

type Column = Omit<TableData['columns'][number], 'id'>;
const make = (columns: Column[], rows: string[][], more: Partial<TableData> = {}): TableData => ({
  columns: columns.map((c, i) => ({ id: `c${i + 1}`, ...c })), rows: rows.map((cells, i) => ({ id: `r${i + 1}`, cells })),
  head: true, note: null, size: 28, space: 18, corners: 16, ...more,
});

const SAMPLES: Record<TableStyle, () => TableData> = {
  plain: () => make([{ name: 'Step', width: 1.4 }, { name: 'Who' }, { name: 'Time', align: 'right', width: 0.8 }], [['Collect ideas', 'Everyone', '20 min'], ['Write the draft', 'Maya', '45 min'], ['Edit and check', 'Jonas', '30 min'], ['Publish', 'Maya', '5 min']]),
  header: () => make([{ name: 'Channel', width: 1.3 }, { name: 'Good for', width: 1.5 }, { name: 'Posts a week', align: 'center' }], [['LinkedIn', 'Lessons and stories', '3'], ['Newsletter', 'Depth', '1'], ['Blog', 'Search', '1'], ['Video', 'Showing how', '2']]),
  striped: () => make([{ name: '#', width: 0.5 }, { name: 'What', width: 2.4 }, { name: 'Minutes', align: 'right' }], [['1', 'Talking to a customer', '20'], ['2', 'Editing an old post', '15'], ['3', 'Answering comments', '10'], ['4', 'Writing first lines', '10'], ['5', 'Reading aloud', '5']]),
  comparison: () => make([{ name: '', width: 1.6 }, { name: 'By hand', align: 'center' }, { name: 'With a system', align: 'center', strong: true }], [['Ideas are kept', N, Y], ['One place for drafts', N, Y], ['Costs nothing', Y, Y], ['Works on a busy day', N, Y]]),
  schedule: () => make([{ name: 'Time', width: 0.7 }, { name: 'What', width: 2 }, { name: 'Where', align: 'right' }], [['09:00', 'Welcome and coffee', 'Hall'], ['10:00', 'First lines that work', 'Room 1'], ['12:30', 'Lunch', 'Garden'], ['14:00', 'Write together', 'Room 2']], { head: false }),
  prices: () => make([{ name: 'What', width: 2.4 }, { name: 'Price', align: 'right' }], [['One post', '$90'], ['Four posts a month', '$320'], ['A carousel', '$180'], ['A talk about your topic', '$450']], { head: false, size: 32 }),
};
export const tableSample = (style: TableStyle): TableData => SAMPLES[style]();
