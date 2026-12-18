import { expect, test } from 'vitest';
import type { RunEvent } from '@vb/schema';
import { newTurn, reduceRun } from './runReducer.ts';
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
