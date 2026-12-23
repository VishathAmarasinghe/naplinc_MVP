import { expect, test } from 'vitest';
import { BLOCK_NAMES } from '@vb/schema';
import { blockItemsProblem, blockLimitLine, blockLimitsForPrompt } from './limits.ts';

test('block limits come from the schemas: list sizes, characters and words per field, at every path', () => {
  expect(blockLimitLine('timeline')).toContain('items 2–6; item title ≤ 24 chars; item text ≤ 60 chars');
  expect(blockLimitLine('beforeAfter')).toContain('after point text ≤ 60 chars');
  expect(blockLimitLine('twoColumnBrief')).toContain('takeaway text ≤ 12 words');
  expect(blockLimitLine('tree')).toContain('at most 3 levels and 5 leaves');
  expect(blockLimitsForPrompt().split('\n')).toHaveLength(BLOCK_NAMES.length);
});

test('blockItemsProblem names the limit the brief items break: count, then length; carousels skip the count', () => {
  const items = (n: number) => Array.from({ length: n }, (_, i) => `Habit ${i + 1}`);
  expect(blockItemsProblem('timeline', items(4))).toBeNull();
  expect(blockItemsProblem('timeline', items(7))).toBe('timeline holds at most 6 items; the brief has 7');
  expect(blockItemsProblem('timeline', items(1))).toBe('timeline needs at least 2 items; the brief has 1');
  expect(blockItemsProblem('bigStat', items(3))).toBe('bigStat holds at most 1 item; the brief has 3');
  expect(blockItemsProblem('beforeAfter', items(6))).toBeNull();
  expect(blockItemsProblem('timeline', ['Short', 'x'.repeat(90)])).toBe('item 2 has 90 characters; one timeline item holds at most 84 (title ≤ 24 chars, text ≤ 60 chars)');
  expect(blockItemsProblem('timeline', items(7), { count: false })).toBeNull();
  expect(blockItemsProblem('timeline', [])).toBeNull();
});
