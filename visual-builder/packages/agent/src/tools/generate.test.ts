import type { BaseMessage } from '@langchain/core/messages';
import { afterAll, beforeAll, expect, test } from 'vitest';
import type { FactsLlm, RunEvent } from '@vb/schema';
import { fakeMeasurer } from '../../test/fakeMeasurer.ts';
import { briefLlm, designLlm } from '../../test/graphState.ts';
import { sampleDesign, testEnv } from '../../test/helpers.ts';
import { handleChatMessage } from '../chat/handleMessage.ts';
import { activeRun } from '../graph/runs.ts';
import type { FakeResponse } from '../models/fake.ts';
import { generateTool, toRunInput } from './generate.ts';
import { registerAgentTool, unregisterAgentTool } from './registry.ts';

beforeAll(() => registerAgentTool(generateTool));
afterAll(() => unregisterAgentTool('generate'));

const empty = sampleDesign((d) => { for (const p of d.pages) (p.root as { children?: unknown[] }).children = []; d.claims = []; });
const factsLlm: FactsLlm = { facts: [], conflicts: [], sourceRoles: [] };
const userText = (m: BaseMessage[]) => m.map((x) => String(x.content)).join('\n');

test('toRunInput: pasted text over 40 words that contains a URL is notes, not a link (review: the needs_text recovery path)', () => {
  const article = `${'Office workers reuse passwords across work and personal accounts, the survey found. '.repeat(5)}Read more at https://news.example.com/reuse today.`;
  expect(toRunInput(article, 'single')).toEqual({ kind: 'notes', text: article.trim(), format: 'single' });
});

test('toRunInput carries the platform from the picker when one is chosen', () => {
  expect(toRunInput("Don't reuse passwords", 'single', 'instagram')).toEqual({ kind: 'idea', text: "Don't reuse passwords", format: 'single', platform: 'instagram' });
});

test('toRunInput: a URL anywhere -> link; more than 40 words -> notes; else idea; format from the toggle', () => {
  expect(toRunInput('make a post from https://example.com/a?b=1 please', 'single')).toEqual({ kind: 'link', url: 'https://example.com/a?b=1', format: 'single' });
  const long = Array.from({ length: 41 }, (_, i) => `word${i}`).join(' ');
  expect(toRunInput(long, 'carousel')).toEqual({ kind: 'notes', text: long, format: 'carousel' });
  expect(toRunInput("  Don't reuse passwords  ", 'single')).toEqual({ kind: 'idea', text: "Don't reuse passwords", format: 'single' });
});

async function chat(responses: FakeResponse[]) {
  const env = await testEnv({ design: empty, responses, measurer: fakeMeasurer(), route: (m) => (userText(m).includes('## This task: look at your page and make it better') ? { critique: [], verdict: 'keep', pages: [], usedFactIds: [] } : /Design this single post/.test(userText(m)) ? designLlm() : undefined) });
  const send = async (message: string) => {
    const events: RunEvent[] = [];
    await handleChatMessage(env.rt, { projectId: env.projectId, message, selection: null, format: 'single', runId: `c${Math.random()}`, engine: 'classic' }, { emit: (e) => events.push(e) });
    return { events, reply: events.filter((e) => e.type === 'message_delta').map((e) => (e as { text: string }).text).join('') };
  };
  return { env, send };
}

test('the empty-design shortcut starts a run: the brief card comes up and the chat turn ends', async () => {
  const { env, send } = await chat([briefLlm(), factsLlm]);
  try {
    const { events, reply } = await send('a post about reusing passwords at work');
    expect(events.find((e) => e.type === 'interrupt')).toMatchObject({ kind: 'approve_brief' });
    expect(reply).toBe("Here's the brief. Check the facts, then approve it.");
    expect(events.at(-1)).toEqual({ type: 'done' });
    expect(await activeRun(env.rt.store, env.projectId)).toMatchObject({ status: 'interrupted', interrupt: { kind: 'approve_brief' } });
    // another message while the brief waits is refused with a hint
    const again = await send('make it blue');
    expect(again.reply).toBe('Approve the words (or the brief) or pick a design first, or cancel the run.');
    expect(env.fake.calls).toHaveLength(2);
  } finally { await env.cleanup(); }
});

test('a chat message while the run waits on its question becomes the answer', async () => {
  const { env, send } = await chat([briefLlm({ missing: { question: 'Has this happened to you?', reason: 'a story' } }), factsLlm]);
  try {
    const first = await send('a post about reusing passwords at work');
    expect(first.reply).toBe('Has this happened to you?');
    const { events } = await send('Yes, my email was taken over in 2025');
    expect(events.find((e) => e.type === 'interrupt')).toMatchObject({ kind: 'approve_brief' });
    expect(userText(env.fake.calls[1]!)).toContain('Yes, my email was taken over in 2025');
  } finally { await env.cleanup(); }
});

test('a link that cannot be read asks for the text instead', async () => {
  const { env, send } = await chat([]);
  try {
    const { reply } = await send('turn http://127.0.0.1:9/page into a post');
    expect(reply).toBe("I couldn't read that page; paste the text instead.");
    expect(await activeRun(env.rt.store, env.projectId)).toBeNull();
  } finally { await env.cleanup(); }
});
