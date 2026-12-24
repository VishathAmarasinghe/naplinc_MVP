import { expect, test } from 'vitest';
import { isOutOfCredits, isRetryable } from './retry.ts';

test('a connection lost while the answer comes in is tried again (paid run C2, 2026-12-24); a mistake of ours is not', () => {
  const lost = new TypeError('terminated', { cause: Object.assign(new Error('read ETIMEDOUT'), { code: 'ETIMEDOUT' }) });
  expect(isRetryable(lost)).toBe(true);
  expect(isRetryable(new TypeError('fetch failed'))).toBe(true);
  expect(isRetryable(new Error('wrapped', { cause: lost }))).toBe(true);
  expect(isRetryable(new TypeError('x is not a function'))).toBe(false);
  expect(isRetryable(Object.assign(new Error('bad'), { status: 400, cause: lost }))).toBe(false);
});

test('an account without credits is told from a rate limit, which is worth waiting for', () => {
  expect(isOutOfCredits(Object.assign(new Error('429 You have no credits remaining. Add credits to continue using the API'), { status: 429 }))).toBe(true);
  expect(isOutOfCredits(Object.assign(new Error('429'), { status: 429, code: 'insufficient_quota' }))).toBe(true);
  expect(isOutOfCredits(Object.assign(new Error('Rate limit reached for gpt-6-luna'), { status: 429 }))).toBe(false);
  expect(isOutOfCredits(new Error('no credits remaining'))).toBe(false);
});
