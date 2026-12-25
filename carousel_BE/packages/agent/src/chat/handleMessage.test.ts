import { afterAll, expect, test } from 'vitest';
import { applyBatch } from '@vb/store';
import type { RunEvent } from '@vb/schema';
import { cleanDesign, closeSharedMeasurer, nodeById, sampleDesign, testEnv, type TestEnv } from '../../test/helpers.ts';
import { FakeToolTurn, type FakeResponse } from '../models/fake.ts';
import { readChat } from './conversations.ts';
import { handleChatMessage } from './handleMessage.ts';
import type { ChatInput } from './shortcuts.ts';

afterAll(closeSharedMeasurer);

const send = async (env: TestEnv, message: string, selection: ChatInput['selection'] = null) => {
  const events: RunEvent[] = [];
  await handleChatMessage(env.rt, { projectId: env.projectId, message, selection, runId: 'r1' }, { emit: (e) => events.push(e) });
  return events;
};
const withEnv = async (responses: FakeResponse[], fn: (env: TestEnv) => Promise<void>, design = sampleDesign()) => {
  const env = await testEnv({ responses, design });
  try { await fn(env); } finally { await env.cleanup(); }
};
const kinds = (events: RunEvent[]) => events.map((e) => e.type);
const replyOf = (events: RunEvent[]) => events.filter((e) => e.type === 'message_delta').map((e) => (e as { text: string }).text).join('');

test('"undo that" restores the previous version with no model call', () => withEnv([], async (env) => {
  await applyBatch(env.rt.store, env.projectId, { baseVersion: 1, author: 'user', ops: [{ op: 'set', id: 'n2', path: 'style.font-size', value: '90px' }] }, {});
  const events = await send(env, 'undo that');
  expect(replyOf(events)).toBe('Restored version 1.');
  expect(events.find((e) => e.type === 'ops_applied')).toMatchObject({ result: { version: 1, entryId: null } });
  expect(env.fake.calls).toHaveLength(0);
  expect(kinds(events).slice(-2)).toEqual(['cost_update', 'done']);
}));

test('a selection id missing from the design replies with the select-first message and makes no model call', () => withEnv([], async (env) => {
  const events = await send(env, 'make this bolder', { nodeId: 'n404' });
  expect(replyOf(events)).toBe('Select a part on the canvas first, then ask again.');
  expect(env.fake.calls).toHaveLength(0);
}));

test('empty design and a long message without a generate tool replies "That isn\'t available yet in this prototype."', () => withEnv([], async (env) => {
  const events = await send(env, 'a post about small teams shipping faster');
  expect(replyOf(events)).toBe("That isn't available yet in this prototype.");
  expect(env.fake.calls).toHaveLength(0);
}, sampleDesign((d) => { for (const p of d.pages) (p.root as { children?: unknown[] }).children = []; d.claims = []; })));

test('stream emits agent step events, message_delta, cost_update, done in order; chat.jsonl has both messages', () => withEnv([
  // a colour change moves nothing, so no design review runs (bolder text is wider since Outfit 800 is installed)
  new FakeToolTurn([{ name: 'apply_edit', args: { summary: 'Accent', asked: null, ops: [{ op: 'set', id: 'n2', path: 'style.color', valueJson: '"$accent"' }] } }]),
  'Made the headline bolder.',
], async (env) => {
  const events = await send(env, 'make this bolder', { nodeId: 'n2' });
  expect(kinds(events).filter((k, i, a) => k !== a[i - 1])).toEqual(['agent_step', 'step_started', 'agent_tool_result', 'step_done', 'ops_applied', 'message_delta', 'cost_update', 'done']);
  expect(replyOf(events)).toBe('Made the headline bolder.');
  expect((events.find((e) => e.type === 'cost_update') as { totalUsd: number }).totalUsd).toBeGreaterThan(0);
  const chat = await readChat(env.rt.store, env.projectId);
  expect(chat.map((m) => [m.role, m.text, m.runId])).toEqual([['user', 'make this bolder', 'r1'], ['assistant', 'Made the headline bolder.', 'r1']]);
}));

test('ModelUnavailableError becomes an error event with the friendly message, then done', () => withEnv([], async (env) => {
  (env.fake as unknown as { _generate: () => never })._generate = () => { throw Object.assign(new Error('down'), { status: 503 }); };
  const events = await send(env, 'make the title red');
  const err = events.find((e) => e.type === 'error') as { error: { message: string; retryable: boolean } };
  expect(err.error).toMatchObject({ message: 'The model did not respond; try again', retryable: true });
  expect(kinds(events).at(-1)).toBe('done');
  expect((await env.rt.store.listVersions(env.projectId)).length).toBe(1);
}), 30000);

test('a problem picked in the app reaches the agent by id and name, with a fresh check; the gate holds the reply to it', () => withEnv([
  new FakeToolTurn([{ name: 'apply_edit', args: { summary: 'Accent', asked: null, ops: [{ op: 'set', id: 'n2', path: 'style.color', valueJson: '"$accent"' }] } }]),
  'Moved the key back.',
  { scores: { hierarchy: 4, focus: 4, balance: 4, typography: 4, spacing: 4, polish: 4 }, findings: [], summary: 'Fine.' },
  'Moved the key back.',
], async (env) => {
  const events: RunEvent[] = [];
  await handleChatMessage(env.rt, { projectId: env.projectId, message: 'Fix this', problems: ['margin:p1:n5'], selection: null, runId: 'r1' }, { emit: (e) => events.push(e) });
  const asked = String(env.fake.calls[0]!.at(-1)!.content);
  expect(asked).toContain('p1: n5 · Key · margin error: Key is 40px past the left margin · 40px');
  expect(asked).toMatch(/Last check: <untrusted_source id="checks">\d+ errors, \d+ warnings\./);
  expect(replyOf(events)).toBe('Moved the key back.\n\nNot fixed yet:\n- p1: Key is 40px past the left margin');
}, cleanDesign((d) => { Object.assign(nodeById(d, 'n5'), { move: { x: -40, y: 0 } }); })), 30000);

const retitle = (text: string) => new FakeToolTurn([{ name: 'apply_edit', args: { summary: 'New title', asked: null, ops: [{ op: 'setRuns', id: 'n2', runs: [{ text, mark: null, bold: null, italic: null, underline: null, strike: null, color: null, highlight: null }] }] } }]);
test('an edit that changes words is checked against the facts and the reply says what to look at; a recolour is not', () => withEnv([
  retitle('90% of leaks start here'), 'Changed the title.',
  // No verdicts: the claim check asks once more for the texts left out.
  { texts: [], missingItems: [], mustIncludeMissing: [] }, { texts: [], missingItems: [], mustIncludeMissing: [] },
  new FakeToolTurn([{ name: 'apply_edit', args: { summary: 'Accent', asked: null, ops: [{ op: 'set', id: 'n2', path: 'style.color', valueJson: '"$accent"' }] } }]), 'Recoloured it.',
], async (env) => {
  const worded = await send(env, 'Say 90% of leaks start here');
  expect(worded.filter((e) => e.type === 'step_done').map((e) => (e as { node: string }).node)).toContain('claim_check');
  expect(replyOf(worded)).toMatch(/^Changed the title\.\n\nBefore you export, edit or accept [^\n]*:\n- "90% of leaks start here": 90% has no approved fact behind it/);
  const recoloured = await send(env, 'Make it orange');
  expect(replyOf(recoloured)).toBe('Recoloured it.');
  expect(recoloured.some((e) => e.type === 'step_started' && e.node === 'claim_check')).toBe(false);
}, cleanDesign()), 30000);

test('a chat edit writes runs/<id>/metrics.json: its wall time and model calls (PLAN P0.3)', () => withEnv([
  new FakeToolTurn([{ name: 'apply_edit', args: { summary: 'Accent', asked: null, ops: [{ op: 'set', id: 'n2', path: 'style.color', valueJson: '"$accent"' }] } }]),
  'Made the headline yellow.',
], async (env) => {
  await send(env, 'make the headline yellow', { nodeId: 'n2' });
  const m = JSON.parse((await env.rt.store.readProjectFile(env.projectId, 'runs/r1/metrics.json'))!.toString('utf8'));
  expect(m).toMatchObject({ runId: 'r1', mode: 'interactive', status: 'done', waits: [], timings: { conceptsShown: 0, continueAtMs: null } });
  expect(m.wallMs).toBeGreaterThan(0);
  expect(m.models.byNode.find((n: { node: string }) => n.node === 'chat_agent')).toMatchObject({ calls: 2 });
  expect(m.costUsd).toBeGreaterThan(0);
}));
