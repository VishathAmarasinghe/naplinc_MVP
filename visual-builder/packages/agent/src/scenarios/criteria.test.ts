import { expect, test } from 'vitest';
import type { CheckReport, Design } from '@vb/schema';
import { baseState, branchOf, sampleConcept } from '../../test/graphState.ts';
import { sampleDesign } from '../../test/helpers.ts';
import { evaluateCriterion, type ScenarioResult } from './criteria.ts';

const c1 = sampleConcept();
const c2 = sampleConcept({ id: 'c2', idea: 'Second', strategy: 'metaphor' });
const c3 = sampleConcept({ id: 'c3', idea: 'Third', strategy: 'data' });
const report = (items: CheckReport['items'] = []): CheckReport => ({ target: {}, passed: !items.some((i) => i.severity === 'error'), items, claims: [], costUsd: 0 });
function result(over: Partial<ScenarioResult> = {}): ScenarioResult {
  const design = sampleDesign();
  return {
    state: baseState('p', {
      concepts: [c1, c2, c3],
      branches: Object.fromEntries([c1, c2, c3].map((c) => [c.id, { ...branchOf(c), design, status: 'ready' as const, roundTrip: [{ pageId: 'p1', percent: 0.02 }] }])),
      costs: [{ node: 'brief', model: 'm', inputTokens: 1, outputTokens: 1, usd: 0.4, ms: 1 }],
    }),
    designs: { c1: design, c2: design, c3: design }, reports: { c1: report(), c2: report(), c3: report() }, trace: [], proposals: [], ...over,
  };
}

test('evaluateCriterion distinctStrategies fails on two "metaphor" concepts', () => {
  const r = evaluateCriterion({ kind: 'distinctStrategies' }, result());
  expect(r.pass).toBe(false);
  expect(r.detail).toContain('metaphor');
  const ok = result();
  ok.state.concepts = [c1, { ...c2, strategy: 'story' }, c3];
  expect(evaluateCriterion({ kind: 'distinctStrategies' }, ok).pass).toBe(true);
});

test('evaluateCriterion: counts, numbers, pages, checks, round trip, cost, inventory and data that is not measured yet', () => {
  const r = result();
  expect(evaluateCriterion({ kind: 'conceptCount', min: 3 }, r)).toMatchObject({ pass: true });
  r.state.branches['c3'] = { ...r.state.branches['c3']!, status: 'failed', design: undefined };
  expect(evaluateCriterion({ kind: 'conceptCount', min: 3 }, r)).toMatchObject({ pass: false, detail: '2 of 3 concepts have a design' });
  // sample texts hold "38%" (the footer's "Jan 2026" is left out)
  expect(evaluateCriterion({ kind: 'numbersSubsetOf', values: ['38%'] }, result()).pass).toBe(true);
  expect(evaluateCriterion({ kind: 'numbersSubsetOf', values: ['40%'] }, result())).toMatchObject({ pass: false, detail: expect.stringContaining('38%') });
  expect(evaluateCriterion({ kind: 'numberAbsent', raw: '38%' }, result()).pass).toBe(false);
  expect(evaluateCriterion({ kind: 'pageCount', n: 2 }, result()).pass).toBe(true);
  expect(evaluateCriterion({ kind: 'blockUsed', block: 'timeline' }, result()).pass).toBe((JSON.stringify(sampleDesign()).includes('"block":"timeline"')));
  expect(evaluateCriterion({ kind: 'noCheckErrors' }, result({ reports: { c1: report([{ check: 'overflow', severity: 'error', pageId: 'p1', nodeId: 'n1', nodeName: 'Page', message: 'cut off' }]) } })))
    .toMatchObject({ pass: false, detail: expect.stringContaining('cut off') });
  expect(evaluateCriterion({ kind: 'roundTripMax', percent: 0.1 }, result()).pass).toBe(true);
  expect(evaluateCriterion({ kind: 'roundTripMax', percent: 0.01 }, result()).pass).toBe(false);
  expect(evaluateCriterion({ kind: 'costMax', usd: 0.5 }, result()).pass).toBe(true);
  expect(evaluateCriterion({ kind: 'costMax', usd: 0.1 }, result()).pass).toBe(false);
  expect(evaluateCriterion({ kind: 'textAbsent', text: 'start with ONE door' }, result()).pass).toBe(false);
  expect(evaluateCriterion({ kind: 'inventoryUnchanged' }, result({ extra: { inventory: { before: ['a', 'b'], after: ['a', 'b'] } } })).pass).toBe(true);
  expect(evaluateCriterion({ kind: 'inventoryUnchanged' }, result({ extra: { inventory: { before: ['a'], after: null } } })).pass).toBe(false);
  expect(evaluateCriterion({ kind: 'timeMax', ms: 1000, of: 'firstConcept' }, result({ extra: { timings: { firstConceptMs: 800 } } })).pass).toBe(true);
  expect(evaluateCriterion({ kind: 'similarityOk' }, result())).toMatchObject({ pass: false, detail: expect.stringMatching(/not measured/) });
  expect(evaluateCriterion({ kind: 'splitProposed' }, result({ proposals: [{ type: 'proposal', kind: 'split', data: {} }] })).pass).toBe(true);
  expect(evaluateCriterion({ kind: 'resumedAfterRestart' }, result({ extra: { resumedAfterRestart: true } })).pass).toBe(true);
});
