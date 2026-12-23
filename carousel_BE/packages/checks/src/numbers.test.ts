import { expect, test } from 'vitest';
import { parseNumbers, sameNumber } from './numbers.ts';

const p = (raw: string) => {
  const [n] = parseNumbers(raw);
  if (!n) throw new Error(`no number in ${raw}`);
  return n;
};

test('parseNumbers: units, currency and multipliers', () => {
  expect(parseNumbers('Tickets down 38% to $4.2M in 2.4 s')).toEqual([
    { raw: '38%', value: 38, unit: '%' }, { raw: '$4.2M', value: 4200000, unit: '$' }, { raw: '2.4 s', value: 2.4, unit: 's' }]);
  expect(parseNumbers('1,200 users in 2026')).toEqual([{ raw: '1,200', value: 1200 }, { raw: '2026', value: 2026 }]);
});

test('parseNumbers: k, million, bn, x, ×, time words and data units', () => {
  expect(parseNumbers('12k signups, €3 million raised, £1.5bn market')).toEqual([
    { raw: '12k', value: 12000 }, { raw: '€3 million', value: 3000000, unit: '€' }, { raw: '£1.5bn', value: 1500000000, unit: '£' }]);
  expect(parseNumbers('3x faster, 10× cheaper')).toEqual([{ raw: '3x', value: 3, unit: 'x' }, { raw: '10×', value: 10, unit: 'x' }]);
  expect(parseNumbers('120 ms, 5 seconds, 15 minutes, 2 hours, 30 days')).toEqual([
    { raw: '120 ms', value: 120, unit: 'ms' }, { raw: '5 seconds', value: 5, unit: 's' }, { raw: '15 minutes', value: 15, unit: 'min' },
    { raw: '2 hours', value: 2, unit: 'h' }, { raw: '30 days', value: 30, unit: 'd' }]);
  expect(parseNumbers('a 4 MB file and 2TB disks')).toEqual([{ raw: '4 MB', value: 4, unit: 'MB' }, { raw: '2TB', value: 2, unit: 'TB' }]);
  // words that only start like a unit are not units
  expect(parseNumbers('5 sales on 3 desks')).toEqual([{ raw: '5', value: 5 }, { raw: '3', value: 3 }]);
});

test('sameNumber: rounding, tolerance and unit normalisation', () => {
  expect(sameNumber(p('38%'), p('38.2%'))).toBe(true);
  expect(sameNumber(p('2.4 s'), p('2400 ms'))).toBe(true);
  expect(sameNumber(p('40%'), p('38%'))).toBe(false);
  expect(sameNumber(p('2 GB'), p('2048 MB'))).toBe(true);
  expect(sameNumber(p('38%'), p('38'))).toBe(false);
  expect(sameNumber(p('$4.2M'), p('$4,200,000'))).toBe(true);
  expect(sameNumber(p('4.2'), p('4.25'))).toBe(false);
  expect(sameNumber(p('4'), p('4.4'))).toBe(true);
});

test('parseNumbers: clock times are one number, minutes after midnight, however they are written (vb4 P1.5)', () => {
  expect(parseNumbers('Friday at 5pm')).toEqual([{ raw: '5pm', value: 1020, unit: 'clock' }]);
  expect(parseNumbers('standup at 9:30 a.m., review at 14:00, retro at 2 PM')).toEqual([
    { raw: '9:30 a.m.', value: 570, unit: 'clock' }, { raw: '14:00', value: 840, unit: 'clock' }, { raw: '2 PM', value: 840, unit: 'clock' }]);
  expect(parseNumbers('12am and 12pm')).toEqual([{ raw: '12am', value: 0, unit: 'clock' }, { raw: '12pm', value: 720, unit: 'clock' }]);
  // not times: a ratio-like score, a version, words that start with am/pm
  expect(parseNumbers('2 amazing teams')).toEqual([{ raw: '2', value: 2 }]);
  expect(parseNumbers('v1.2 ships')).toEqual([]);
});

test('parseNumbers: weeks, months and years are durations (vb4 P1.5)', () => {
  expect(parseNumbers('4 months, 2 weeks, 3 years, 1 wk, 6 mo, 2 yrs')).toEqual([
    { raw: '4 months', value: 4, unit: 'mo' }, { raw: '2 weeks', value: 2, unit: 'wk' }, { raw: '3 years', value: 3, unit: 'yr' },
    { raw: '1 wk', value: 1, unit: 'wk' }, { raw: '6 mo', value: 6, unit: 'mo' }, { raw: '2 yrs', value: 2, unit: 'yr' }]);
  expect(parseNumbers('5 moments')).toEqual([{ raw: '5', value: 5 }]);
});

test('sameNumber: clock times match across 12- and 24-hour forms; durations do not match a bare number or another span', () => {
  expect(sameNumber(p('2pm'), p('14:00'))).toBe(true);
  expect(sameNumber(p('14:00'), p('2 p.m.'))).toBe(true);
  expect(sameNumber(p('3pm'), p('14:00'))).toBe(false);
  expect(sameNumber(p('2:05pm'), p('2pm'))).toBe(false);
  expect(sameNumber(p('2pm'), p('2'))).toBe(false);
  expect(sameNumber(p('4 months'), p('4 weeks'))).toBe(false);
  expect(sameNumber(p('4 months'), p('4'))).toBe(false);
  expect(sameNumber(p('12 months'), p('1 year'))).toBe(true);
  expect(sameNumber(p('2 weeks'), p('14 days'))).toBe(true);
  expect(sameNumber(p('1 hour'), p('60 minutes'))).toBe(true);
});
