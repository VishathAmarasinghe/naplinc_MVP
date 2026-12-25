import { expect, test } from 'vitest';
import type { RunEvent } from '@vb/schema';
import { testEnv, type TestEnv } from '../../test/helpers.ts';
import { addEntry, answerLine, changeChat, chatPage, CHAT_BIN_DAYS, eventsFile, listChats, nameFrom, noteInChat, openChat, readChat, searchChats } from './conversations.ts';
import { Jobs } from './jobs.ts';

const withEnv = async (fn: (env: TestEnv) => Promise<void>) => { const env = await testEnv({}); try { await fn(env); } finally { await env.cleanup(); } };

test('a chat from before there were conversations is the first of them, with its answers', () => withEnv(async ({ rt: { store }, projectId }) => {
  for (const [role, text] of [['user', 'Make the title shorter'], ['assistant', 'Done.']]) await store.appendProjectLine(projectId, 'chat.jsonl', { role, text, at: '2026-12-24T10:00:00.000Z', runId: 'r1' });
  expect(await listChats(store, projectId)).toMatchObject([{ id: 'first', name: 'Make the title shorter', usedAt: '2026-12-24T10:00:00.000Z' }]);
  const { turns } = await chatPage(store, projectId, 'first', { limit: 20 });
  expect(turns).toMatchObject([{ role: 'user', text: 'Make the title shorter', events: [{ type: 'message_delta', text: 'Done.' }, { type: 'done' }] }]);
}));

test('conversations: named by the first message, found by words, renamed, put in the bin and back, gone after 30 days', () => withEnv(async ({ rt: { store }, projectId }) => {
  const say = async (id: string, text: string, turn: string) => { await openChat(store, projectId, id, text); await addEntry(store, projectId, id, { role: 'user', text, runId: turn }); await store.appendProjectLine(projectId, eventsFile(turn), { type: 'done' }); };
  await say('one', 'Make every title a little bit shorter than it is now and keep the numbers please', 't1');
  await say('two', 'Warmer colours', 't2');
  const chats = await listChats(store, projectId);
  expect(chats.map((c) => c.name)).toEqual(['Warmer colours', 'Make every title a little bit shorter than it is now and…']);
  expect((await searchChats(store, projectId, 'NUMBERS')).map((c) => c.id)).toEqual(['one']);
  expect(await changeChat(store, projectId, 'one', { name: 'Titles' })).toMatchObject({ name: 'Titles' });
  expect((await changeChat(store, projectId, 'two', { inBin: true })).deletedAt).toBeTruthy();
  // The bin is not "the last used one".
  expect(await openChat(store, projectId, undefined, 'x')).toBe('one');
  expect((await changeChat(store, projectId, 'two', { inBin: false })).deletedAt).toBeUndefined();
  await changeChat(store, projectId, 'two', { inBin: true });
  expect((await listChats(store, projectId, Date.now() + (CHAT_BIN_DAYS - 1) * 86_400_000)).length).toBe(2);
  expect((await listChats(store, projectId, Date.now() + (CHAT_BIN_DAYS + 1) * 86_400_000)).map((c) => c.id)).toEqual(['one']);
  expect(await store.readProjectFile(projectId, eventsFile('t2'))).toBeNull();
  expect(await store.readProjectFile(projectId, eventsFile('t1'))).not.toBeNull();
  await expect(openChat(store, projectId, '../x', 'x')).rejects.toThrow('invalid conversation id');
}));

test('a long conversation comes in parts, the newest first; a note stands at its place', () => withEnv(async ({ rt: { store }, projectId }) => {
  await openChat(store, projectId, 'long', 'm0');
  for (let i = 0; i < 5; i++) { await addEntry(store, projectId, 'long', { role: 'user', text: `m${i}`, runId: `t${i}` }); await addEntry(store, projectId, 'long', { role: 'assistant', text: `a${i}`, runId: `t${i}` }); }
  await noteInChat(store, projectId, 'Version 12 restored');
  const last = await chatPage(store, projectId, 'long', { limit: 3 });
  expect(last.turns.map((t) => t.text)).toEqual(['m3', 'm4', 'Version 12 restored']);
  const before = await chatPage(store, projectId, 'long', { limit: 3, before: last.from });
  expect(before.turns.map((t) => t.text)).toEqual(['m0', 'm1', 'm2']);
  expect(before.from).toBe(0);
}));

test('a job: its events are numbered, a late reader gets them all, one that comes back only the new ones; one job at a time', () => withEnv(async ({ rt: { store }, projectId }) => {
  await openChat(store, projectId, 'c', 'x');
  const jobs = new Jobs();
  let go!: () => void;
  const gate = new Promise<void>((r) => { go = r; });
  const at = { projectId, chatId: 'c', turnId: 't1' };
  const job = jobs.start(store, at, async ({ emit }) => { emit({ type: 'agent_note', text: 'a' }); await gate; emit({ type: 'message_delta', text: 'b' }); emit({ type: 'done' }); })!;
  expect(jobs.start(store, { ...at, turnId: 't2' }, async () => {})).toBeNull();
  const read = async (from: number) => { const out: [number, RunEvent['type']][] = []; for await (const e of jobs.follow(job, from)) if (e) out.push([e.n, e.event.type]); return out; };
  const both = Promise.all([read(0), read(2)]);
  go();
  expect(await both).toEqual([[[0, 'agent_note'], [1, 'message_delta'], [2, 'done']], [[2, 'done']]]);
  expect(jobs.active(projectId)).toBeNull();
  expect((await chatPage(store, projectId, 'c', { limit: 5 })).turns).toEqual([]);
  // An answer on a card has no reply of its own; what was said is kept for the search.
  expect(await readChat(store, projectId, 'c')).toMatchObject([{ role: 'assistant', text: 'b', runId: 't1' }]);
}));

test('names and answers in words', () => {
  expect(nameFrom('  Hello\n there ')).toBe('Hello there');
  expect(answerLine({ kind: 'pick_concept', action: 'pick', conceptId: 'c2' })).toBe('You picked look 2');
  expect(answerLine({ kind: 'pick_concept', action: 'mix', conceptId: 'c2', coverOf: 'c1' })).toBe('You picked the cover of look 1 with the slides of look 2');
  expect(answerLine({ kind: 'approve_copy', action: 'approve', edits: [1, 2] })).toBe('You approved the words, with 2 texts of your own');
});
