import { expect, test } from 'vitest';
import { conceptStatusLine } from './conceptStatus.ts';

test('the picker says how each concept got ready', () => {
  expect(conceptStatusLine({ status: 'ready', rounds: 0 })).toBeNull();
  expect(conceptStatusLine({ status: 'ready_after_fix', rounds: 1 })).toBe('Fixed in 1 round');
  expect(conceptStatusLine({ status: 'ready_after_fix', rounds: 2 })).toBe('Fixed in 2 rounds');
  expect(conceptStatusLine({ status: 'fallback', rounds: 2 })).toBe('Simplified to a smart block');
  expect(conceptStatusLine({ status: 'needs_fix', rounds: 2 })).toBe('Needs fixes');
});
