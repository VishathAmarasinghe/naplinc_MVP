import { expect, test } from 'vitest';
import type { RunEvent } from '@vb/schema';
import { newTurn, reduceRun, reviewLine } from './runReducer.ts';
import { stepLabel } from './stepLabels.ts';

const run = (events: RunEvent[]) => events.reduce(reduceRun, newTurn());
const set = { op: 'set', id: 'n2', path: 'style.font-weight', value: '900' };

test('agent steps use their label; notes go under the current step (or before the first); deltas join into the reply', () => {
  const t = run([
    { type: 'run_status', runId: 'r1', status: 'running' },
    { type: 'agent_note', text: 'Checking first.' },
    { type: 'step_started', node: 'read_design', label: 'Reading the design' },
    { type: 'step_done', node: 'read_design', label: 'Reading the design', ms: 3 },
    { type: 'step_started', node: 'apply_edit', label: 'Applying 1 change' },
    { type: 'agent_note', text: 'Now the colour.' },
    { type: 'message_delta', text: 'Made it ' },
    { type: 'message_delta', text: 'bolder.' },
  ]);
  expect(t.runId).toBe('r1');
  expect(t.notes).toEqual(['Checking first.']);
  expect(t.steps.map((s) => [s.label, s.done, s.notes])).toEqual([['Reading the design', true, []], ['Applying 1 change', false, ['Now the colour.']]]);
  expect(t.text).toBe('Made it bolder.');
  expect(t.running).toBe(true);
});

test('agent ops_applied with an entry becomes a change; all-skipped (entryId null) keeps the skips; undo shortcut adds none', () => {
  const skipped = [{ op: { ...set, id: 'n99' }, reason: 'missing', message: 'no n99' }];
  const t = run([
    { type: 'ops_applied', author: 'agent', result: { version: 2, applied: [set], skipped, entryId: 'e1' } },
    { type: 'ops_applied', author: 'agent', result: { version: 2, applied: [], skipped, entryId: null } },
    { type: 'ops_applied', author: 'agent', result: { version: 1, applied: [], skipped: [], entryId: null } },
  ]);
  expect(t.changes.map((c) => [c.entryId, c.applied.length, c.skipped.length])).toEqual([['e1', 1, 1], [null, 0, 1]]);
});

test('cost, error and done; the closing run_status ends the turn', () => {
  const t = run([
    { type: 'error', error: { node: 'chat', message: 'The model did not respond; try again', retryable: true } },
    { type: 'cost_update', totalUsd: 0.0012 },
    { type: 'done' },
  ]);
  expect(t.error).toBe('The model did not respond; try again');
  expect(t.costUsd).toBe(0.0012);
  expect(t.running).toBe(false);
});

test('stepLabels: the event label wins; generation nodes fall back with the branch filled in; unknown nodes show their name', () => {
  expect(stepLabel({ node: 'screenshot', label: 'Looking at page 2' })).toBe('Looking at page 2');
  expect(stepLabel({ node: 'brief' })).toBe('Writing the brief');
  expect(stepLabel({ node: 'facts' })).toBe('Checking the facts');
  expect(stepLabel({ node: 'concepts' })).toBe('Thinking of three concepts');
  expect(stepLabel({ node: 'design', branch: '2' })).toBe('Concept 2 of 3');
  expect(stepLabel({ node: 'check', branch: '1' })).toBe('Checking concept 1');
  expect(stepLabel({ node: 'fix', branch: '3' })).toBe('Fixing concept 3');
  expect(stepLabel({ node: 'convert', branch: '1' })).toBe('Making concept 1 editable');
  expect(stepLabel({ node: 'export' })).toBe('Exporting');
  expect(stepLabel({ node: 'mystery' })).toBe('mystery');
});

const review = (round: number, passed: boolean, priorities: ('P0' | 'P1' | 'P2')[] = [], needsUser = 0): RunEvent => ({
  type: 'design_review', round, passed, scores: { hierarchy: 4 }, summary: 's',
  findings: priorities.map((priority, i) => ({ priority, pageId: 'p1', partId: 'n2', problem: 'x', fix: 'y', needsUser: i < needsUser })),
});

test('reducer keeps design_review events in order and polishFrom on the change', () => {
  const centre = { op: 'set', id: 'n2', path: 'style.text-align', value: 'center' };
  const t = run([
    { type: 'step_started', node: 'design_review', label: 'Reviewing the design' },
    review(1, false, ['P1']),
    review(2, true),
    { type: 'ops_applied', author: 'agent', polishFrom: 1, result: { version: 2, applied: [set, centre], skipped: [], entryId: 'e1' } },
  ]);
  expect(t.reviews.map((r) => [r.round, r.passed])).toEqual([[1, false], [2, true]]);
  expect(t.changes[0]!.polishFrom).toBe(1);
  expect(run([{ type: 'ops_applied', author: 'agent', result: { version: 2, applied: [set], skipped: [], entryId: 'e1' } }]).changes[0]!.polishFrom).toBeNull();
  expect(stepLabel({ node: 'design_review' })).toBe('Reviewing the design');
  expect(stepLabel({ node: 'load_skill' })).toBe('Reading a skill');
});

test('reviewLine: none, passed, passed after polish, N issues open', () => {
  const lines = (evs: RunEvent[]) => reviewLine(run(evs).reviews);
  expect(lines([])).toBeNull();
  expect(lines([review(1, true)])).toBe('Design review: passed');
  expect(lines([review(1, false, ['P1']), review(2, true)])).toBe('Design review: passed after polish');
  expect(lines([review(1, false, ['P1']), review(2, false, ['P0', 'P1', 'P2'])])).toBe('Design review: 2 issues open');
  expect(lines([review(1, false, ['P1'])])).toBe('Design review: 1 issue open');
  expect(lines([review(1, false, ['P2'])])).toBe('Design review: not passed');
  // Findings only the user can fix are counted apart.
  expect(lines([review(1, true, ['P0'], 1)])).toBe('Design review: passed · 1 needs you');
  expect(lines([review(1, false, ['P0', 'P1'], 1)])).toBe('Design review: 1 issue open · 1 needs you');
});
