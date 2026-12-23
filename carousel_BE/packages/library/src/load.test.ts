import { fileURLToPath } from 'node:url';
import { expect, test, vi } from 'vitest';
import { loadLibrary } from './load.ts';

const FIXTURES = fileURLToPath(new URL('../fixtures', import.meta.url));

test('items with rights null are not loaded', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  const items = await loadLibrary(FIXTURES);
  expect(items.map((i) => i.id).sort()).toEqual(['ref-news-01', 'ref-process-01', 'ref-stat-01', 'tpl-cover-01']);
  // the invalid item is skipped with a reason
  expect(warn.mock.calls.some((c) => String(c[0]).includes('ref-broken-01'))).toBe(true);
  warn.mockRestore();
});

test('a missing library folder loads as empty', async () => {
  expect(await loadLibrary(FIXTURES + '/nope')).toEqual([]);
});
