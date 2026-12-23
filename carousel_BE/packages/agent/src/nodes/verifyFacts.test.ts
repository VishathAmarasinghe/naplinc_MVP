import { describe, expect, test } from 'vitest';
import type { Source } from '@vb/schema';
import { settleConflicts, verifyFacts } from './verifyFacts.ts';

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

const R1 = src('s1', [
  '3 lessons from splitting our monolith into microservices last year:',
  '1. Start with the seams, not the services. We mapped which modules changed together before drawing any boundaries.',
  '2. One database per service is the goal, not day one. We shared the database for 4 months and it was fine.',
  '3. Add tracing before you split. Without it, our first incident took 6 hours to find.',
]);

test('R1: the intro, each lesson\'s lead sentence and its support sentence are kept as facts (vb4 P1.5)', () => {
  const r = verifyFacts({ ...none, facts: [
    { claim: "From last year's monolith-to-microservices split", quote: '3 lessons from splitting our monolith into microservices last year', sourceId: 's1', paragraphId: 'p1' },
    { claim: 'Start with the seams, not the services', quote: 'Start with the seams, not the services.', sourceId: 's1', paragraphId: 'p2' },
    { claim: 'Map which modules change together before drawing boundaries', quote: 'We mapped which modules changed together before drawing any boundaries.', sourceId: 's1', paragraphId: 'p2' },
    { claim: 'The shared database was fine for 4 months', quote: 'We shared the database for 4 months and it was fine.', sourceId: 's1', paragraphId: 'p3' },
    { claim: 'The first incident took 6 hours to find', quote: 'Without it, our first incident took 6 hours to find.', sourceId: 's1', paragraphId: 'p4' },
  ] }, [R1]);
  expect(r.dropped).toEqual([]);
  expect(r.facts.map((f) => f.claim)).toContain('Start with the seams, not the services');
  expect(r.facts.find((f) => f.claim.includes('4 months'))!.numbers).toEqual([{ raw: '4 months', value: 4, unit: 'mo' }]);
});

test('times and durations must match their quote: 4 weeks is not 4 months; 2pm is 14:00 (vb4 P1.5)', () => {
  const r = verifyFacts({ ...none, facts: [
    { claim: 'The shared database was fine for 4 weeks', quote: 'We shared the database for 4 months and it was fine.', sourceId: 's1', paragraphId: 'p3' },
    { claim: 'Standup moved to 2pm', quote: 'we moved standup to 14:00', sourceId: 's2', paragraphId: 'p1' },
    { claim: 'Standup moved to 3pm', quote: 'we moved standup to 14:00', sourceId: 's2', paragraphId: 'p1' },
  ] }, [R1, src('s2', ['In March we moved standup to 14:00 for the whole team.'])]);
  expect(r.facts.map((f) => f.claim)).toEqual(['Standup moved to 2pm']);
  expect(r.dropped.map((d) => d.reason)).toEqual(['number not in the quote', 'number not in the quote']);
});

test('two sources giving different durations for the same thing conflict', () => {
  const r = verifyFacts({ ...none, facts: [
    { claim: 'We shared the database for 4 months', quote: 'We shared the database for 4 months and it was fine.', sourceId: 's1', paragraphId: 'p3' },
    { claim: 'We shared the database for 6 weeks', quote: 'they shared the database for 6 weeks', sourceId: 's2', paragraphId: 'p1' },
  ] }, [R1, src('s2', ['In the write-up they shared the database for 6 weeks before splitting it.'])]);
  expect(r.conflicts).toHaveLength(1);
  expect(r.facts.filter((f) => !f.approved)).toHaveLength(1);
});

test('facts added later keep the earlier ids, go on counting, and are compared with the earlier ones (two agents)', () => {
  const sources = [src('s1', ['Churn fell to 4% after launch.', 'We mailed everyone.']), src('s2', ['Churn fell to 9% after launch.'], { role: 'original' })];
  const first = verifyFacts({ ...none, facts: [
    { claim: 'Churn fell to 4% after launch', quote: 'Churn fell to 4% after launch.', sourceId: 's1', paragraphId: 'p1' }, { claim: 'They mailed everyone', quote: 'We mailed everyone.', sourceId: 's1', paragraphId: 'p2' },
  ] }, sources).facts;
  const again = { claim: 'They mailed everyone', quote: 'We mailed everyone.', sourceId: 's1', paragraphId: 'p2' };
  const r = verifyFacts({ ...none, facts: [again, { claim: 'Churn fell to 9% after launch', quote: 'Churn fell to 9% after launch.', sourceId: 's2', paragraphId: 'p1' }] }, sources, first);
  expect(r.facts.map((f) => [f.id, f.approved])).toEqual([['f1', false], ['f2', true], ['f3', true]]);
  expect(r.conflicts).toMatchObject([{ factIds: ['f1', 'f3'], preferredFactId: 'f3' }]);
  expect(first[0]!.approved).toBe(true); // the caller's list is not changed
  // A gap in the ids is not filled: an id always means the same fact.
  expect(verifyFacts({ ...none, facts: [again] }, sources, [{ ...first[0]!, id: 'f7' }]).facts.map((f) => f.id)).toEqual(['f7', 'f8']);
});

describe('settling a conflict', () => {
  const src = (id: string, kind: Source['kind']): Source => ({ id, kind, role: 'unknown', paragraphs: [{ id: 'p1', text: id === 's1' ? 'Builds cost us 45 minutes a day.' : 'Builds cost teams 61 minutes a day.' }] });
  const raw = (id: string, q: string) => ({ claim: q, quote: q, sourceId: id, paragraphId: 'p1' });
  const at = (a: Source['kind'], b: Source['kind']) => {
    const sources = [src('s1', a), src('s2', b)];
    const v = verifyFacts({ facts: [raw('s1', 'Builds cost us 45 minutes a day.'), raw('s2', 'Builds cost teams 61 minutes a day.')], conflicts: [{ factIndexes: [0, 1], note: 'two times', preferredIndex: 0 }], sourceRoles: [] }, sources);
    return { sources, ...v, settle: (keep: string | null, reason = 'newer') => settleConflicts(v.facts, v.conflicts, sources, [{ factIds: ['f1', 'f2'], keep, reason }]) };
  };

  test('the user\'s own words come before a link, and a link before the web', () => {
    expect(at('web', 'notes').conflicts[0]!.preferredFactId).toBe('f2');
    expect(at('web', 'link').conflicts[0]!.preferredFactId).toBe('f2');
  });
  test('the agent may choose the other one, or keep both, with a reason', () => {
    const web = at('web', 'web');
    expect(web.settle('f2').facts.map((f) => f.approved)).toEqual([false, true]);
    expect(web.settle('f2').conflicts[0]).toMatchObject({ preferredFactId: 'f2', note: 'f2 is used. newer' });
    expect(web.settle(null, 'different teams').facts.map((f) => [f.approved, f.conflictsWith])).toEqual([[true, undefined], [true, undefined]]);
    expect(web.settle('f2', ' ').refused).toEqual(['f1 and f2: say why.']);
    expect(web.settle('f9').refused[0]).toContain('"f9" is not one of them');
  });
  test('never a page over the user\'s own words', () => {
    const mine = at('notes', 'web').settle('f2');
    expect(mine.refused[0]).toContain('a page does not overrule them');
    expect(mine.facts.map((f) => f.approved)).toEqual([true, false]);
  });
});

test('a year in the claim may stand in the title, the date or another paragraph of the source; other numbers and other years may not', () => {
  const page = src('s1', ['Six in 10 (62%) find different passwords difficult to remember.'], { kind: 'web', title: 'Password survey 2026', publishedAt: '2025-11-02' });
  const at = (claim: string) => verifyFacts({ ...none, facts: [{ claim, quote: 'Six in 10 (62%) find different passwords difficult to remember.', sourceId: 's1', paragraphId: 'p1' }] }, [page]).dropped.map((d) => d.reason);
  expect(at('In 2026, 62% found passwords difficult to remember')).toEqual([]);
  expect(at('In 2025, 62% found passwords difficult to remember')).toEqual([]);
  expect(at('In 2019, 62% found passwords difficult to remember')).toEqual(['number not in the quote']);
  expect(at('In 2026, 62% of 536 people found passwords difficult')).toEqual(['number not in the quote']);
});
