import type { RunEvent } from '@vb/schema';
import { expect, test } from 'vitest';
import { parseBlock } from './sse';
import { laneStatus, newTurn, reduceTurn, turnOf } from './turn';

const step = (callId: string, over: object = {}): RunEvent => ({ type: 'agent_step', agent: 'design', callId, thinking: 'I think.', tool: 'draw_page', ...over } as RunEvent);
const result = (callId: string, over: object = {}): RunEvent => ({ type: 'agent_tool_result', agent: 'design', callId, tool: 'draw_page', text: 'ok', ok: true, ...over } as RunEvent);

test('several slides drawn at once: every step, picture and failure goes to its own slide', () => {
  const at = (slideId: string) => ({ branch: 'c1', slideId });
  const t = turnOf([
    { type: 'step_started', node: 'slide', ...at('p3'), label: 'Drawing slide 3 of 4' }, { type: 'step_started', node: 'slide', ...at('p4'), label: 'Drawing slide 4 of 4' },
    step('a', at('p3')), step('b', at('p4')), { type: 'step_started', node: 'draw_page', ...at('p3'), label: 'Drawing the page' }, result('b', { ...at('p4'), ok: false }), result('a', at('p3')),
    { type: 'draft_updated', ...at('p4'), version: 1, thumbnail: '/x.png', blocked: 1 }, { type: 'step_done', node: 'slide', ...at('p3') },
  ], true);
  expect(t.flow).toEqual([{ kind: 'lane', key: 'c1/p3' }, { kind: 'lane', key: 'c1/p4' }]);
  expect(t.lanes['c1/p3']).toMatchObject({ title: 'Drawing slide 3 of 4', done: true, items: [{ callId: 'a', label: 'Drawing the page', result: { ok: true } }] });
  expect(t.lanes['c1/p4']).toMatchObject({ done: false, items: [{ callId: 'b', result: { ok: false } }, { kind: 'version', blocked: 1 }] });
  expect(laneStatus(t.lanes['c1/p4']!)).toBe('Designer is thinking…');
});

test('the chat agent speaks in the conversation itself; its change stands where it was made', () => {
  const t = turnOf([
    { type: 'run_status', runId: 't1', status: 'running' }, step('a', { agent: 'chat', tool: 'apply_edit' }), result('a', { agent: 'chat', tool: 'apply_edit' }),
    { type: 'ops_applied', author: 'agent', label: 'Warmer', result: { version: 3, applied: [{}], skipped: [], entryId: 'e1' }, said: { applied: ['Set the colour'], skipped: [] } },
    { type: 'message_delta', text: 'Do' }, { type: 'message_delta', text: 'ne.' }, { type: 'done' },
  ], false);
  expect(t.flow.map((f) => f.kind)).toEqual(['step', 'change']);
  expect(t).toMatchObject({ text: 'Done.', error: null, running: false, runId: 't1', seen: 7 });
  expect(t.flow[1]).toMatchObject({ change: { entryId: 'e1', version: 3, label: 'Warmer', applied: ['Set the colour'] } });
});

test('a turn without an ending was broken off; one that waits for an answer, or says something after its ending, was not', () => {
  const begin: RunEvent = { type: 'run_status', runId: 'r', status: 'running' };
  expect(turnOf([begin, step('a')], false).error).toContain('broken off');
  expect(turnOf([], false).error).toContain('broken off');
  expect(turnOf([begin, { type: 'interrupt', kind: 'question', data: {} }, { type: 'run_status', runId: 'r', status: 'interrupted' }], false).error).toBeNull();
  expect(turnOf([begin, { type: 'run_status', runId: 'r', status: 'done' }, { type: 'message_delta', text: 'Saved.' }], false).error).toBeNull();
});

test('one slide that failed does not end the work', () => {
  const t = [{ type: 'step_started', node: 'draft', branch: 'c2', label: 'Drafting a glass' }, { type: 'error', error: { node: 'draft', branch: 'c2', message: 'No picture', retryable: true } }].reduce((x, e) => reduceTurn(x, e as RunEvent), newTurn());
  expect(t).toMatchObject({ error: null, running: true });
  expect(t.lanes.c2).toMatchObject({ title: 'Look 2 · a glass', items: [{ kind: 'mark', text: 'No picture', bad: true }] });
});

test('a block of the stream has its number; a comment is nothing', () => {
  expect(parseBlock('id: 4\ndata: {"type":"done"}')).toEqual({ n: 4, event: { type: 'done' } });
  expect(parseBlock(': still working')).toBeNull();
});
