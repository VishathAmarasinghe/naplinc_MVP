import { afterAll, expect, test } from 'vitest';
import { applyBatch } from '@vb/store';
import type { RunEvent } from '@vb/schema';
import { closeSharedMeasurer, sampleDesign, testEnv, type TestEnv } from '../../test/helpers.ts';
import { FakeToolTurn, type FakeResponse } from '../models/fake.ts';
import { readChat } from './chatLog.ts';
import { handleChatMessage } from './handleMessage.ts';
import type { ChatInput } from './shortcuts.ts';

afterAll(closeSharedMeasurer);

const send = async (env: TestEnv, message: string, selection: ChatInput['selection'] = null) => {
  const events: RunEvent[] = [];
  await handleChatMessage(env.rt, { projectId: env.projectId, message, selection, format: 'carousel', runId: 'r1' }, { emit: (e) => events.push(e) });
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
  new FakeToolTurn([{ name: 'apply_edit', args: { summary: 'Accent', ops: [{ op: 'set', id: 'n2', path: 'style.color', valueJson: '"$accent"' }] } }]),
  'Made the headline bolder.',
], async (env) => {
  const events = await send(env, 'make this bolder', { nodeId: 'n2' });
  expect(kinds(events).filter((k, i, a) => k !== a[i - 1])).toEqual(['step_started', 'step_done', 'ops_applied', 'message_delta', 'cost_update', 'done']);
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
