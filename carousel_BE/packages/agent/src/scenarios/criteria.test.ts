import { expect, test } from 'vitest';
import { text, words } from '../../test/team.ts';
import { nextStoryline } from '../team/storyline.ts';
import { evaluateCriterion } from './criteria.ts';

test('a time in the example words on a drawn thing is not a made-up number; the same time in a slide\'s own words is (paid run C2, 2026-12-24)', () => {
  const judge = (kind: 'example' | 'detail') => {
    const raw = words();
    raw.slides[1]!.texts.push(text('x1', '09:12 Checkout errors begin', { kind }));
    const values = ['40', '1', '2', '3', '4', '5'];
    return evaluateCriterion({ kind: 'numbersSubsetOf', values }, { state: { storyline: nextStoryline(raw, null), facts: [], sources: [], conflicts: [] }, costUsd: 0, ms: 0, total: null });
  };
  expect(judge('example')).toMatchObject({ pass: true });
  expect(judge('detail')).toMatchObject({ pass: false, detail: expect.stringContaining('09') });
});
