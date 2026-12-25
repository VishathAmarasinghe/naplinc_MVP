import { afterAll, beforeAll, expect, test } from 'vitest';
import type { RunEvent, Storyline } from '@vb/schema';
import { sampleDesign } from '../../test/helpers.ts';
import { agentCalls, facts, said, saveFacts, saveStory, TAP_NOTES, teamEnv, turn, write } from '../../test/team.ts';
import { handleChatMessage, type ChatInput } from '../chat/handleMessage.ts';
import { activeRun } from '../graph/runs.ts';
import { saveWordsDraft } from '../graph/wordsDraft.ts';
import type { FakeResponse } from '../models/fake.ts';
import { saveUpload } from '../sources/uploads.ts';
import { generateTool, toRunInput } from './generate.ts';
import { registerAgentTool, unregisterAgentTool } from './registry.ts';

beforeAll(() => registerAgentTool(generateTool));
afterAll(() => unregisterAgentTool('generate'));

const empty = sampleDesign((d) => { for (const p of d.pages) (p.root as { children?: unknown[] }).children = []; d.claims = []; });

test('toRunInput: pasted text over 40 words that contains a URL is notes, not a link', () => {
  const article = `${'Office workers reuse passwords across work and personal accounts, the survey found. '.repeat(5)}Read more at https://news.example.com/reuse today.`;
  expect(toRunInput(article)).toEqual({ kind: 'notes', text: article.trim() });
});

test('toRunInput: a URL anywhere is a link; more than 40 words are notes; else an idea', () => {
  expect(toRunInput('make a carousel from https://example.com/a?b=1 please')).toEqual({ kind: 'link', url: 'https://example.com/a?b=1' });
  const long = Array.from({ length: 41 }, (_, i) => `word${i}`).join(' ');
  expect(toRunInput(long)).toEqual({ kind: 'notes', text: long });
  expect(toRunInput("  Don't reuse passwords  ")).toEqual({ kind: 'idea', text: "Don't reuse passwords" });
});

test('toRunInput carries what the user chose: platform, slides, no web search, files', () => {
  expect(toRunInput('Taps', { platform: 'instagram', slides: 6, research: 'off', files: ['file-000000000001'] })).toEqual({
    kind: 'idea', text: 'Taps', platform: 'instagram', slides: 6, research: 'off', extraSources: [{ kind: 'file', file: 'file-000000000001' }],
  });
});

async function chat(responses: FakeResponse[], design = empty) {
  const env = await teamEnv(responses, { design });
  const send = async (message: string, over: Partial<ChatInput> = {}) => {
    const events: RunEvent[] = [];
    await handleChatMessage(env.rt, { projectId: env.projectId, message, selection: null, runId: `c${Math.random()}`, ...over }, { emit: (e) => events.push(e) });
    return { events, reply: events.filter((e) => e.type === 'message_delta').map((e) => (e as { text: string }).text).join('') };
  };
  return { env, send };
}

test('a message on an empty design starts a run and ends the chat turn at the storyline; the next message is about the words, with the user\'s own changes', async () => {
  const { env, send } = await chat([saveFacts(), saveStory(), write(), saveStory(), write()]);
  try {
    const { events, reply } = await send(TAP_NOTES);
    expect(events.find((e) => e.type === 'interrupt')).toMatchObject({ kind: 'approve_copy' });
    expect(reply).toContain('Here is the storyline of your carousel');
    expect(events.at(-1)).toEqual({ type: 'done' });
    const run = (await activeRun(env.rt.store, env.projectId))!;
    const { storyline } = run.interrupt!.data as { storyline: Storyline };
    await saveWordsDraft(env.rt.store, env.projectId, run.runId, { version: 1, edits: [{ id: storyline.slides[1]!.title.id, text: 'My own title' }] });
    expect((await send('make the titles shorter')).reply).toContain('Here is the storyline of your carousel');
    expect(env.fake.remaining).toBe(0);
    expect(JSON.stringify(agentCalls(env).at(-1))).toContain('make the titles shorter');
    expect(JSON.stringify(agentCalls(env).at(-1))).toContain('My own title');
    await send('Looks good!');
    const now = (await activeRun(env.rt.store, env.projectId))!;
    expect(now).toMatchObject({ interrupt: { kind: 'pick_concept' } });
    // Every slide by name, and the two that are drawn as pictures: what the screen shows of a look.
    const looks = now.interrupt!.data as { slides: { id: string; title: string }[]; concepts: { status: string; pictures: Record<string, string> }[] };
    expect(looks.slides.map((x) => x.id)).toEqual(storyline.slides.map((x) => x.id));
  } finally { await env.cleanup(); }
}, 30_000);

test('a few words are enough with a document, which the agent reads as a source of the user\'s', async () => {
  const { env, send } = await chat([saveFacts({ facts: facts().facts.map((f) => ({ ...f, sourceId: 's2' })) }), saveStory(), write()]);
  try {
    const file = await saveUpload(env.rt.store, env.projectId, 'Taps.txt', Buffer.from(TAP_NOTES));
    const { events } = await send('Make it', { files: [file.id] });
    expect(events.find((e) => e.type === 'interrupt')).toMatchObject({ data: { sources: [{ id: 's1' }, { id: 's2', kind: 'file' }] } });
    const first = said(agentCalls(env)[0]!);
    expect(first).toContain('and a file (below)');
    expect(first).toContain(TAP_NOTES.split('\n')[0]!);
  } finally { await env.cleanup(); }
});

test('a chat message while the run waits on its question becomes the answer', async () => {
  const { env, send } = await chat([turn('ask_user', { question: 'Has this happened to you?', reason: 'a story' }), saveFacts(), saveStory(), write()]);
  try {
    expect((await send(TAP_NOTES)).reply).toBe('Has this happened to you?');
    const { events } = await send('Yes, our cellar was full of water in 2025');
    expect(events.find((e) => e.type === 'interrupt')).toMatchObject({ kind: 'approve_copy' });
    expect(said(agentCalls(env)[1]!)).toContain('Yes, our cellar was full of water in 2025');
  } finally { await env.cleanup(); }
});

test('a link that cannot be read asks for the text instead', async () => {
  const { env, send } = await chat([]);
  try {
    expect((await send('turn http://127.0.0.1:9/page into a carousel')).reply).toBe("I couldn't read that page; paste the text instead.");
    expect(await activeRun(env.rt.store, env.projectId)).toBeNull();
  } finally { await env.cleanup(); }
});

test('a carousel that has slides is never written over: the user is offered a new one', async () => {
  const { env, send } = await chat([turn('generate', {})], sampleDesign());
  try {
    const { events, reply } = await send('Make a carousel about bread');
    expect(events).toContainEqual({ type: 'new_carousel', text: 'Make a carousel about bread' });
    expect(reply).toContain('This carousel stays as it is');
    expect(await activeRun(env.rt.store, env.projectId)).toBeNull();
  } finally { await env.cleanup(); }
});
