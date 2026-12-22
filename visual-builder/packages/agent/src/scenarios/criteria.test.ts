import { expect, test } from 'vitest';
import type { CheckReport, ClaimReport } from '@vb/schema';
import { baseState, branchOf, sampleBrief, sampleConcept } from '../../test/graphState.ts';
import { sampleDesign } from '../../test/helpers.ts';
import { evaluateCriterion, evaluatePerDesign, type ScenarioResult } from './criteria.ts';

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

test('itemsPresent: every brief item on every design, by its lead sentence or most of its words', () => {
  const withItems = (items: string[] | null) => {
    const r = result();
    r.state.brief = { ...(r.state.brief ?? sampleBrief()), items };
    return r;
  };
  expect(evaluateCriterion({ kind: 'itemsPresent' }, withItems(null))).toMatchObject({ pass: true, detail: 'the brief has no items' });
  // The lead sentence is enough: designs may drop the support sentence.
  expect(evaluateCriterion({ kind: 'itemsPresent' }, withItems(['Start with one door. Doors are where people get in, so they come first.', 'Pick the task you repeat most and automate it first'])))
    .toMatchObject({ pass: true, detail: '2 items on all 3 designs' });
  const r = evaluateCriterion({ kind: 'itemsPresent' }, withItems(['Start with one door', 'Rotate your passwords every quarter']));
  expect(r.pass).toBe(false);
  expect(r.detail).toBe('c1 misses "Rotate your passwords every quarter"; c2 misses "Rotate your passwords every quarter"; c3 misses "Rotate your passwords every quarter"');
});

test('itemsPresent per design: a draft whose words changed is held to its own words, the others to the run\'s', () => {
  const r = result();
  const brief = (items: string[]) => ({ ...(r.state.brief ?? sampleBrief()), items });
  r.state.brief = brief(['Start with one door', 'Rotate your passwords every quarter']);
  const own = { c1: brief(['Start with one door']), c2: brief(['Start with one door']), c3: brief(['Start with one door']) };
  expect(evaluatePerDesign({ kind: 'itemsPresent' }, r, own)).toEqual({ pass: true, detail: 'each of 3 designs against its own words: 1 items on all 1 designs' });
  // c2 keeps the run's brief: only c2 is held to the item none of the designs shows.
  const { c2: _kept, ...changed } = own;
  expect(evaluatePerDesign({ kind: 'itemsPresent' }, r, changed)).toEqual({ pass: false, detail: 'c2 misses "Rotate your passwords every quarter"' });
});

test('claimCheck: flagged texts, missing items and terms of the saved design', () => {
  const text = (partId: string, verdict: ClaimReport['texts'][number]['verdict'], accepted = false) => ({
    partId, pageId: 'p1', name: partId, text: `text ${partId}`, factIds: [], verdict, reason: 'r', by: 'model' as const, accepted,
  });
  const claims = (texts: ClaimReport['texts'], missingItems: string[] = [], mustIncludeMissing: string[] = []): ClaimReport =>
    ({ version: 1, at: 'now', basis: 'b', texts, missingItems, mustIncludeMissing });
  expect(evaluateCriterion({ kind: 'claimCheck', maxFlagged: 0 }, result())).toMatchObject({ pass: false, detail: 'not measured (no claim check was saved)' });
  expect(evaluateCriterion({ kind: 'claimCheck', maxFlagged: 0 }, result({ claims: [claims([text('n1', 'supported'), text('n2', 'framing'), text('n3', 'unsupported', true)])] })))
    .toMatchObject({ pass: true, detail: '3 texts: 1 supported, 1 framing, 0 unsupported, 0 overstated' });
  const bad = evaluateCriterion({ kind: 'claimCheck', maxFlagged: 0 }, result({ claims: [claims([text('n1', 'overstated')], ['Add tracing'], ['3 Cs'])] }));
  expect(bad.pass).toBe(false);
  expect(bad.detail).toBe('1 texts: 0 supported, 0 framing, 0 unsupported, 1 overstated; flagged: "text n1"; items missing: Add tracing; terms missing: 3 Cs');
  expect(evaluateCriterion({ kind: 'claimCheck', maxFlagged: 1 }, result({ claims: [claims([text('n1', 'overstated')])] })).pass).toBe(true);
});

test('criteria read the words and numbers of smart blocks too: a fallback concept is a block (v4-p1 R3 c2, R4 c3)', () => {
  // the R3 c2 fallback: a two-column brief holding every item, shortened to a title and a line
  const block = sampleDesign((d) => {
    (d.pages[0]!.root as { children: unknown[] }).children = [{ id: 'n50', type: 'block', block: 'twoColumnBrief', name: 'Brief', data: {
      points: [{ id: 'i2', icon: 'tabler:terminal-2', title: 'Write the subject as a command', text: '“Fix login timeout,” not “Fixed stuff.”' }],
      panel: { title: 'At the boundary', items: [{ id: 'i5', text: 'Keep one change per commit.' }] },
      takeaway: { icon: 'tabler:bulb', title: 'Message explains', text: 'Cut review time by 40%.' },
    } }];
  });
  const r = result({ designs: { c1: block } });
  r.state.brief = { ...(r.state.brief ?? sampleBrief()), items: ['Write the subject as a command: "Fix login timeout", not "Fixed stuff". It reads like what the commit does.', 'Keep one change per commit.'] };
  expect(evaluateCriterion({ kind: 'itemsPresent' }, r)).toMatchObject({ pass: true, detail: '2 items on all 1 designs' });
  // a number only in block data is held to the list, and found when required
  expect(evaluateCriterion({ kind: 'numbersSubsetOf', values: [] }, r)).toMatchObject({ pass: false, detail: expect.stringContaining('40%') });
  expect(evaluateCriterion({ kind: 'numberAbsent', raw: '40%' }, r).pass).toBe(false);
});
