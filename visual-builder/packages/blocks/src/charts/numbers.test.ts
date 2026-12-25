import { expect, test } from 'vitest';
import { niceScale, plainNumber, readNumber, shortNumber } from './numbers.ts';

test('numbers are written with commas, and short ones with a letter', () => {
  expect([0, 1234567.5, -8, 0.125, 0.004, 1e12].map(plainNumber)).toEqual(['0', '1,234,567.5', '−8', '0.13', '0.004', '1,000,000,000,000']);
  expect([999, 1000, 45000.5, 999960, 1234567, -2500000, 1e12, 0].map(shortNumber)).toEqual(['999', '1K', '45K', '1M', '1.2M', '−2.5M', '1T', '0']);
  expect(plainNumber(-0.0000000001)).not.toBe('−0');
});

test('what people type or paste is read as a number', () => {
  const cases: [string, number | null | undefined][] = [
    ['12', 12], [' 1,200 ', 1200], ['1,234,567.5', 1234567.5], ['1.234.567,5', 1234567.5], ['3,5', 3.5], ['0,125', 0.125], ['12%', 12], ['$90', 90], ['-$90', -90], ['40 €', 40],
    ['−3', -3], ['1 200', 1200], ["1'200", 1200], ['.5', 0.5], ['5.', 5], ['', null], ['  ', null], ['-', undefined], ['abc', undefined], ['1-2', undefined], ['12,34,5', undefined], ['1e5', undefined], ['%', undefined],
  ];
  for (const [text, n] of cases) expect(readNumber(text), text).toBe(n);
});

test('a scale has round steps and holds every number', () => {
  expect(niceScale(0, 48)).toEqual({ min: 0, max: 60, ticks: [0, 20, 40, 60] });
  expect(niceScale(0, 0).max).toBe(1);
  for (const [a, b] of [[0, 0.03], [-15, 20], [0, 1e12], [-7, -7], [3, 3], [0.1, 0.3], [0, 999999]] as const) {
    const s = niceScale(a, b);
    expect(s.min).toBeLessThanOrEqual(a);
    expect(s.max).toBeGreaterThanOrEqual(b);
    expect(s.ticks.length).toBeGreaterThan(1);
    expect(s.ticks.length).toBeLessThan(8);
    expect(s.ticks.at(-1)).toBe(s.max);
  }
});
