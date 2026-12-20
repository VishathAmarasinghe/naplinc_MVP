import { expect, test } from 'vitest';
import { BLOCK_NAMES } from '@vb/schema';
import { blockLimitLine, blockLimitsForPrompt } from './limits.ts';

test('block limits come from the schemas: list sizes, characters and words per field, at every path', () => {
  expect(blockLimitLine('timeline')).toContain('items 2–6; item title ≤ 24 chars; item text ≤ 60 chars');
  expect(blockLimitLine('beforeAfter')).toContain('after point text ≤ 60 chars');
  expect(blockLimitLine('twoColumnBrief')).toContain('takeaway text ≤ 12 words');
  expect(blockLimitLine('tree')).toContain('at most 3 levels and 5 leaves');
  expect(blockLimitsForPrompt().split('\n')).toHaveLength(BLOCK_NAMES.length);
});
