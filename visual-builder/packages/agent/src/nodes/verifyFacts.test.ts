import { expect, test } from 'vitest';
import type { Source } from '@vb/schema';
import { verifyFacts } from './verifyFacts.ts';

const src = (id: string, paragraphs: string[], over: Partial<Source> = {}): Source =>
  ({ id, kind: 'notes', role: 'unknown', paragraphs: paragraphs.map((text, i) => ({ id: `p${i + 1}`, text })), ...over });

const none = { conflicts: [], sourceRoles: [] };

test('fact whose quote is not in the paragraph is dropped', () => {
  const r = verifyFacts({ ...none, facts: [
    { claim: 'Reuse is common', quote: 'most people reuse passwords', sourceId: 's1', paragraphId: 'p1' },
    { claim: 'Reuse rose', quote: 'reuse rose sharply', sourceId: 's1', paragraphId: 'p9' },
    { claim: 'Managers help', quote: 'A password manager   removes the need', sourceId: 's1', paragraphId: 'p2' },
  ] }, [src('s1', ['Many people reuse passwords.', 'A password manager removes the need to remember logins.'])]);
  expect(r.facts.map((f) => [f.id, f.claim])).toEqual([['f1', 'Managers help']]);
  expect(r.dropped).toEqual([
    { claim: 'Reuse is common', reason: 'quote not found in the source' },
    { claim: 'Reuse rose', reason: 'quote not found in the source' },
  ]);
  expect(r.facts[0]).toMatchObject({ approved: true, numbers: [], sourceId: 's1', paragraphId: 'p2' });
});

test('curly quotes and line breaks in the source still match', () => {
  const r = verifyFacts({ ...none, facts: [{ claim: 'Teams said it saves time', quote: '"it saves us time"', sourceId: 's1', paragraphId: 'p1' }] },
    [src('s1', ['Teams said \u201Cit saves\nus time\u201D every week.'])]);
  expect(r.facts).toHaveLength(1);
});

test('fact with a number missing from its quote is dropped (S5)', () => {
  const r = verifyFacts({ ...none, facts: [
    { claim: '62% reuse passwords', quote: '62% reuse the same password', sourceId: 's1', paragraphId: 'p1' },
    { claim: '70% reuse passwords', quote: '62% reuse the same password', sourceId: 's1', paragraphId: 'p1' },
    { claim: 'Takeovers fell by 38%', quote: 'saw fewer account takeovers', sourceId: 's1', paragraphId: 'p1' },
  ] }, [src('s1', ['A survey found 62% reuse the same password; teams with managers saw fewer account takeovers.'])]);
  expect(r.facts.map((f) => f.claim)).toEqual(['62% reuse passwords']);
  expect(r.facts[0]!.numbers).toEqual([{ raw: '62%', value: 62, unit: '%' }]);
  expect(r.dropped.map((d) => d.reason)).toEqual(['number not in the quote', 'number not in the quote']);
});

test('conflicting numbers across sources flagged; original source preferred; secondary approved false (S4)', () => {
  const sources = [
    src('s1', ['A blog says 70% of workers reuse passwords at work.'], { kind: 'link' }),
    src('s2', ['The survey found 62% of workers reuse passwords at work.'], { kind: 'link' }),
  ];
  const r = verifyFacts({
    facts: [
      { claim: '70% of workers reuse passwords', quote: '70% of workers reuse passwords at work', sourceId: 's1', paragraphId: 'p1' },
      { claim: '62% of workers reuse passwords', quote: '62% of workers reuse passwords at work', sourceId: 's2', paragraphId: 'p1' },
    ],
    conflicts: [],
    sourceRoles: [{ sourceId: 's1', role: 'secondary' }, { sourceId: 's2', role: 'original' }],
  }, sources);
  expect(r.conflicts).toEqual([{ factIds: ['f1', 'f2'], note: expect.stringContaining('70%'), preferredFactId: 'f2' }]);
  expect(r.facts.find((f) => f.id === 'f1')).toMatchObject({ approved: false, conflictsWith: ['f2'] });
  expect(r.facts.find((f) => f.id === 'f2')).toMatchObject({ approved: true });
});

test('model conflicts map to fact ids and skip dropped facts; unrelated numbers are not conflicts', () => {
  const sources = [src('s1', ['Sales grew 20% in Q1.', 'Hiring grew 5% this year.']), src('s2', ['Sales grew 25% in Q1, says a report.'])];
  const r = verifyFacts({
    facts: [
      { claim: 'Sales grew 20%', quote: 'Sales grew 20% in Q1', sourceId: 's1', paragraphId: 'p1' },
      { claim: 'Invented', quote: 'not there', sourceId: 's1', paragraphId: 'p1' },
      { claim: 'Hiring grew 5%', quote: 'Hiring grew 5%', sourceId: 's1', paragraphId: 'p2' },
      { claim: 'Sales grew 25%', quote: 'Sales grew 25% in Q1', sourceId: 's2', paragraphId: 'p1' },
    ],
    conflicts: [{ factIndexes: [0, 3], note: 'Q1 sales growth differs', preferredIndex: 3 }, { factIndexes: [1, 2], note: 'x', preferredIndex: 1 }],
    sourceRoles: [],
  }, sources);
  expect(r.conflicts).toEqual([{ factIds: ['f1', 'f3'], note: 'Q1 sales growth differs', preferredFactId: 'f3' }]);
  expect(r.facts.map((f) => [f.id, f.approved])).toEqual([['f1', false], ['f2', true], ['f3', true]]);
});

test('paragraph ids written as the prompt label "[p2]" still resolve', () => {
  const r = verifyFacts({ ...none, facts: [{ claim: 'Managers help', quote: 'A password manager removes the need', sourceId: 's1', paragraphId: '[p2]' }] },
    [src('s1', ['Many people reuse passwords.', 'A password manager removes the need to remember logins.'])]);
  expect(r.facts.map((f) => f.paragraphId)).toEqual(['p2']);
});
