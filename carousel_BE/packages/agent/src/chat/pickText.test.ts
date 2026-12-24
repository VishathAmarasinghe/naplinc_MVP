import { expect, test } from 'vitest';
import { pickFromText } from './pickText.ts';

test('a mix, a pick and "more" are understood; everything else is not guessed', () => {
  const mix = { kind: 'pick_concept', action: 'mix', conceptId: 'c3', coverOf: 'c1' };
  for (const m of ['cover of 1, slides of 3', 'The cover of look 1 with the slides of look 3.', 'slides from the third, cover from the first', 'cover of c1 and the rest of c3']) expect(pickFromText(m), m).toEqual(mix);
  for (const m of ['2', 'look 2', 'use the second one', "I'll take 2", 'pick design 2 please']) expect(pickFromText(m), m).toEqual({ kind: 'pick_concept', action: 'pick', conceptId: 'c2' });
  for (const m of ['three more', 'more', 'show me three more looks']) expect(pickFromText(m), m).toEqual({ kind: 'pick_concept', action: 'more' });
  for (const m of ['cover of 1', 'look 2 but in blue', 'I do not like 2', 'make the title of 3 shorter', 'what is the difference between 1 and 3']) expect(pickFromText(m), m).toBeNull();
});
