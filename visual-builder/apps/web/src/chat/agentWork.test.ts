import { expect, test } from 'vitest';
import type { RunEvent } from '@vb/schema';
import { emptyWork, laneCounts, laneStatus, laneTitle, reduceWork, type StepItem } from './agentWork.ts';
import { newTurn, reduceRun } from './runReducer.ts';

const run = (events: RunEvent[]) => events.reduce(reduceWork, emptyWork());
const step = (callId: string, agent: 'content' | 'design', tool: string, branch?: string, args: Record<string, string> = {}): RunEvent =>
  ({ type: 'agent_step', agent, callId, thinking: `thinking ${callId}`, tool, args, ...(branch ? { branch } : {}) });

test('the content agent, the directions and each draft get a lane; steps get their label, result and the messages in order', () => {
  const w = run([
    step('a1', 'content', 'save_facts'),
    { type: 'step_started', node: 'save_facts', label: 'Saving 2 facts' },
    { type: 'agent_tool_result', agent: 'content', callId: 'a1', tool: 'save_facts', text: 'Saved 2 facts.', ok: true },
    { type: 'agent_message', message: { id: 'm1', from: 'content', to: 'design', text: 'Here are the words.', replyTo: null } },
    { type: 'step_started', node: 'directions', label: 'Planning three directions' },
    step('d1', 'design', 'plan_directions'),
    { type: 'step_done', node: 'directions' },
    { type: 'step_started', node: 'draft', branch: 'c1', label: 'Drafting One tap in the middle' },
    step('d2', 'design', 'draw_page', 'c1', { html: '(900 characters of HTML)' }),
    { type: 'draft_updated', branch: 'c1', version: 1, thumbnail: '/x.png', blocked: 1 },
    { type: 'agent_tool_result', agent: 'design', branch: 'c1', callId: 'd2', tool: 'draw_page', text: 'Version 1.', ok: true },
    step('d3', 'design', 'message_content', 'c1'),
    { type: 'agent_tool_result', agent: 'design', branch: 'c1', callId: 'd3', tool: 'message_content', text: 'Sent.', ok: true },
    { type: 'agent_message', branch: 'c1', message: { id: 'm2', from: 'design', to: 'content', text: 'The proof is too long.', replyTo: 'm1' } },
    step('a2', 'content', 'save_copy', 'c1'),
    { type: 'agent_tool_result', agent: 'content', branch: 'c1', callId: 'a2', tool: 'save_copy', text: 'Refused: too long.', ok: false },
  ]);
  expect(w.lanes.map((l) => l.key)).toEqual(['words', 'directions', 'c1']);
  const [words, directions, c1] = w.lanes;
  expect(words!.done).toBe(true);
  expect(words!.items[0]).toMatchObject({ kind: 'step', label: 'Saving 2 facts', result: { text: 'Saved 2 facts.', ok: true } });
  expect(directions!.done).toBe(true);
  expect(laneTitle(c1!)).toBe('Draft 1 · One tap in the middle');
  expect(c1!.items.map((i) => i.kind)).toEqual(['step', 'version', 'step', 'message', 'step']);
  expect((c1!.items[4] as StepItem).result).toEqual({ text: 'Refused: too long.', ok: false });
  expect(laneCounts(c1!)).toBe('3 steps · 1 message · 1 version');
  // The message is still open for its reader until the content agent's step: then that step is what happens now.
  expect(laneStatus({ ...c1!, items: c1!.items.slice(0, 4) })).toBe('Content agent is reading the message…');
  expect(laneStatus(c1!)).toBe('Content agent is thinking…');
  expect(laneStatus({ ...c1!, items: c1!.items.slice(0, 1).map((i) => ({ ...i, result: undefined }) as StepItem) })).toBe('Designer: Drawing the page…');
});

test('the polish is its own lane title; its end and the changed words are kept', () => {
  const w = run([
    { type: 'polish_started', branch: 'c2' },
    { type: 'step_started', node: 'polish', branch: 'c2', label: 'Polishing A garden bed' },
    step('p1', 'design', 'edit_page', 'c2', { review: 'The gap under the headline is too big.' }),
    { type: 'polish_done', branch: 'c2', version: 4, thumbnail: '/y.png', status: 'ready' },
    { type: 'copy_changes', branch: 'c2', changes: [{ id: 't1', before: 'a', after: 'b' }], newFacts: [], labels: ['Kitchen'] },
  ]);
  expect(laneTitle(w.lanes[0]!)).toBe('Polishing draft 2 · A garden bed');
  expect(w.lanes[0]!.done).toBe(true);
  expect(w.lanes[0]!.items.at(-1)).toEqual({ kind: 'mark', text: 'Polish finished at version 4' });
  expect(w.changes?.labels).toEqual(['Kitchen']);
});

test('the turn keeps the agents\' tool steps out of its step list, and its other steps in', () => {
  const t = [
    { type: 'step_started', node: 'draft', branch: 'c1', label: 'Drafting X' },
    step('d1', 'design', 'draw_page', 'c1'),
    { type: 'step_started', node: 'draw_page', branch: 'c1', label: 'Drawing the whole page' },
    { type: 'step_done', node: 'draw_page', branch: 'c1' },
  ].reduce((acc, e) => reduceRun(acc, e as RunEvent), newTurn());
  expect(t.steps.map((s) => s.node)).toEqual(['draft']);
  expect(t.work.lanes[0]!.items[0]).toMatchObject({ kind: 'step', label: 'Drawing the whole page' });
});

test('load_skill: the design agent\'s moodboard reads show in its lane; today\'s chat agent\'s skill reads stay in the step list', () => {
  const team = [
    { type: 'step_started', node: 'directions', label: 'Planning three directions' },
    step('d1', 'design', 'load_skill', undefined, { name: 'middle-types' }),
    { type: 'step_started', node: 'load_skill', label: 'Looking at the middle-types moodboard' },
    { type: 'agent_tool_result', agent: 'design', callId: 'd1', tool: 'load_skill', text: 'Skill middle-types, version 1.', ok: true },
  ] as RunEvent[];
  const t = team.reduce(reduceRun, newTurn());
  expect(t.steps.map((s) => s.node)).toEqual(['directions']); // the planning stage, not the read
  expect(t.work.lanes[0]!.items[0]).toMatchObject({ kind: 'step', tool: 'load_skill', label: 'Looking at the middle-types moodboard', result: { ok: true } });
  const chat = ([{ type: 'step_started', node: 'load_skill', label: 'Reading the carousel-design skill' }] as RunEvent[]).reduce(reduceRun, newTurn());
  expect(chat.steps.map((s) => s.label)).toEqual(['Reading the carousel-design skill']);
});
