import { describe, expect, test } from 'vitest';
import { commonIn, normalizeRuns, styleRange } from './runs';

describe('runs', () => {
  const runs = [{ text: 'Fix the ' }, { text: 'system', mark: 'primary' as const }, { text: ', not the person' }];

  test('a highlight on part of the words splits and joins runs', () => {
    expect(styleRange(runs, 4, 7, 'mark', 'primary')).toEqual([{ text: 'Fix ' }, { text: 'the', mark: 'primary' }, { text: ' ' }, { text: 'system', mark: 'primary' }, { text: ', not the person' }]);
    expect(styleRange(runs, 0, 30, 'mark', undefined)).toEqual([{ text: 'Fix the system, not the person' }]);
    expect(styleRange(runs, 8, 14, 'color', '#FF0000')[1]).toEqual({ text: 'system', mark: 'primary', color: '#FF0000' });
  });

  test('the value all chosen words share', () => {
    expect(commonIn(runs, 8, 14, 'mark')).toBe('primary');
    expect(commonIn(runs, 6, 14, 'mark')).toBeUndefined();
  });

  test('empty runs go, equal neighbours join', () => {
    expect(normalizeRuns([{ text: 'a' }, { text: '' }, { text: 'b' }, { text: 'c', bold: true }])).toEqual([{ text: 'ab' }, { text: 'c', bold: true }]);
  });
});
