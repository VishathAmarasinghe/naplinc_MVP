import { expect, test } from 'vitest';
import { costUsd } from './cost.ts';

test('costUsd charges cached input at the cached rate, rounded to 6 decimals', () => {
  expect(costUsd({ inputPerMTok: 2, cachedInputPerMTok: 0.5, outputPerMTok: 8 } as any, { input: 1_000_000, cachedInput: 500_000, output: 100_000 })).toBe(2.05);
  expect(costUsd({ inputPerMTok: 0.25, cachedInputPerMTok: 0.025, outputPerMTok: 2 } as any, { input: 3, cachedInput: 0, output: 1 })).toBe(0.000003);
});
