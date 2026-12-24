import { expect, test } from 'vitest';
import type { MakeReviewLlm } from '@vb/schema';
import { settle } from './critic.ts';

/** What the other designer names weighs more than its marks: in the paid run of 2026-12-24 it gave a 4 to slides of grey lines. */
const slide = (over: Partial<MakeReviewLlm['slides'][number]> = {}) => ({ pageId: 'p2', drawing: 'thing' as const, besideReference: 'equal' as const, why: 'The log is large and readable.', fix: 'Write the three times into it.', ...over });
const review = (over: Partial<MakeReviewLlm> = {}): MakeReviewLlm => ({ slides: [slide()], character: 'not_asked', scores: { hierarchy: 4, focus: 4, balance: 4, typography: 4, spacing: 4, polish: 4 }, findings: [], summary: 'Clean.', ...over });
const P2 = { priority: 'P2' as const, pageId: 'p2', partId: null, problem: 'A tight gap', fix: 'Add 12px.', needsUser: false };

test('good slides pass, with small points on the record', () => {
  expect(settle(review({ findings: [P2] }), ['p2'], null)).toMatchObject({ good: true, findings: [P2] });
});

test('a placeholder or a slide weaker than the reference is a finding, whatever the scores and the list say', () => {
  const blank = settle(review({ slides: [slide({ drawing: 'placeholder', why: 'Five grey lines.' })], findings: [P2] }), ['p2'], null);
  expect(blank.good).toBe(false);
  expect(blank.findings.at(-1)).toMatchObject({ priority: 'P1', pageId: 'p2', problem: 'The drawing is a placeholder. Five grey lines.', fix: 'Write the three times into it.' });
  expect(settle(review({ slides: [slide({ besideReference: 'weaker' })] }), ['p2'], null)).toMatchObject({ good: false, findings: [{ priority: 'P1' }] });
  // Said once: a serious point it already listed for that slide is enough. Slides of others are not judged.
  const P1 = { ...P2, priority: 'P1' as const };
  expect(settle(review({ slides: [slide({ besideReference: 'weaker' }), slide({ pageId: 'p9', drawing: 'placeholder' })], findings: [P1] }), ['p2'], null).findings).toEqual([P1]);
});

test('the template a look is made from has to be recognised in it', () => {
  expect(settle(review({ character: 'lost' }), ['p1', 'p2'], 'The road and the pins.')).toMatchObject({ good: false, findings: [{ priority: 'P1', pageId: 'p1', fix: expect.stringContaining('The road and the pins.') }] });
  expect(settle(review({ character: 'lost' }), ['p2'], null).good).toBe(true);
});
