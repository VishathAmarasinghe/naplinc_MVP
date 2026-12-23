import { expect, test } from 'vitest';
import { around, findPassage } from './passages.ts';

const page = ['Intro.', 'In spring we asked homes. A dripping tap wastes 15 litres a day in an average home. Few people know it.', 'After.', 'End.'].map((text, i) => ({ id: `p${i + 1}`, text }));

test('a quote is found as the page writes it, whatever its case and quotation marks', () => {
  expect(findPassage(page, '"a dripping tap WASTES 15 litres"', 'x')).toEqual({ paragraphId: 'p2', quote: 'A dripping tap wastes 15 litres' });
});
test('a quote that is not word for word gives the nearest sentence, but only one with every number of the claim', () => {
  expect(findPassage(page, 'A dripping tap can waste 15 litres in an average home', 'A tap wastes 15 litres')).toEqual({ paragraphId: 'p2', quote: 'A dripping tap wastes 15 litres a day in an average home.' });
  expect(findPassage(page, 'A dripping tap can waste 18 litres in an average home', 'A tap wastes 18 litres')).toBeNull();
  expect(findPassage(page, 'Gardens need rain in summer', 'Gardens need rain')).toBeNull();
});
test('a used paragraph keeps its neighbours', () => {
  expect(around(page, ['p1']).map((p) => p.id)).toEqual(['p1', 'p2']);
  expect(around(page, ['p3']).map((p) => p.id)).toEqual(['p2', 'p3', 'p4']);
});
