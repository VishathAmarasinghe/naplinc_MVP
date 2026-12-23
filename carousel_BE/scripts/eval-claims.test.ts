import { expect, test } from 'vitest';
import { testEnv } from '../packages/agent/test/helpers.ts';
import { fakeMeasurer } from '../packages/agent/test/fakeMeasurer.ts';
import { loadClaimCases, scoreClaims } from './eval-claims.ts';

test('the claim eval counts fine texts let through and real claims caught, and names each wrong verdict', async () => {
  const cases = { note: '', cases: [{ name: 'water', facts: ['Drink water before coffee'], texts: [
    { role: 'headline', factIds: ['f1'], text: 'Coffee can wait', expect: 'pass' as const },
    { role: 'label', factIds: [], text: 'COFFEE FIRST', expect: 'pass' as const },
    { role: 'body', factIds: [], text: 'Water wakes you faster', expect: 'flag' as const },
  ] }] };
  const env = await testEnv({ measurer: fakeMeasurer(), responses: [{ texts: [
    { partId: 'n2', reason: 'makes no claim', verdict: 'framing', suggestion: null },
    { partId: 'n3', reason: 'says coffee comes first', verdict: 'unsupported', suggestion: null },
    { partId: 'n4', reason: 'promises a result', verdict: 'unsupported', suggestion: null },
  ], missingItems: [], mustIncludeMissing: [] }] });
  try {
    const s = await scoreClaims(env.rt, env.projectId, cases);
    expect([s.pass, s.flag]).toEqual([{ right: 1, of: 2 }, { right: 1, of: 1 }]);
    expect(s.wrong).toEqual(['water: "COFFEE FIRST" should pass, got unsupported (says coffee comes first)']);
  } finally { await env.cleanup(); }
});

test('the saved cases hold fine texts and real claims, and mark only facts they list', async () => {
  const { cases } = await loadClaimCases();
  const texts = cases.flatMap((c) => c.texts.map((t) => ({ ...t, facts: c.facts.length })));
  expect(texts.filter((t) => t.expect === 'flag').length).toBeGreaterThan(10);
  expect(texts.filter((t) => t.expect === 'pass').length).toBeGreaterThan(25);
  for (const t of texts) for (const f of t.factIds) expect(Number(f.slice(1))).toBeLessThanOrEqual(t.facts);
});
