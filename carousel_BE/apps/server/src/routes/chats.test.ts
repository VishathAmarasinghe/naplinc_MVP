import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import brandJson from '../../../../workspace/brand.json' with { type: 'json' };
import { FakeToolTurn, generateTool, registerAgentTool, unregisterAgentTool, type FakeResponse } from '@vb/agent';
import { loadBrand, type RunEvent } from '@vb/schema';
import { closeSharedMeasurer, sampleDesign, testEnv, type TestEnv } from '../../../../packages/agent/test/helpers.ts';
import { saveFacts, saveStory, TAP_NOTES, teamEnv, write } from '../../../../packages/agent/test/team.ts';
import { createApp } from '../app.ts';

vi.setConfig({ testTimeout: 30_000 });
beforeAll(() => registerAgentTool(generateTool));
afterAll(async () => { unregisterAgentTool('generate'); await closeSharedMeasurer(); });

/** The conversations of the plan (5.9): what was live, what comes back, and what a new one knows. */

type App = ReturnType<typeof createApp>;
const appOf = (env: Pick<TestEnv, 'rt'>) => createApp({ store: env.rt.store, brand: loadBrand(brandJson), runtime: env.rt });
const headers = { 'content-type': 'application/json' };
const parseSse = (text: string) => text.split('\n').filter((l) => l.startsWith('data:')).map((l) => JSON.parse(l.slice(5)) as RunEvent);
const json = async <T>(r: Response | Promise<Response>) => (await (await r).json()) as T;
type Page = { turns: { role: string; text: string; runId: string; about?: unknown; events: RunEvent[] }[]; from: number; undone: string[] };
type List = { chats: { id: string; name: string; changes: number; deletedAt?: string }[]; live: { turnId: string; chatId: string } | null };

const accent = (summary: string) => new FakeToolTurn([{ name: 'apply_edit', args: { summary, asked: null, ops: [{ op: 'set', id: 'n2', path: 'style.color', valueJson: '"$accent"' }] } }], '', 'The accent colour says it best.');
const withApp = async (responses: FakeResponse[], fn: (env: TestEnv, app: App, to: ReturnType<typeof calls>) => Promise<void>) => {
  const env = await testEnv({ responses });
  try { const app = appOf(env); await fn(env, app, calls(app, env.projectId)); } finally { await env.cleanup(); }
};
const calls = (app: App, id: string) => ({
  send: (message: string, more: object = {}) => app.request('/api/chat', { method: 'POST', headers, body: JSON.stringify({ projectId: id, message, selection: null, ...more }) }),
  list: (q = '') => json<List>(app.request(`/api/projects/${id}/chats?q=${q}`)),
  page: (chat: string) => json<Page>(app.request(`/api/projects/${id}/chats/${chat}`)),
  post: (path: string, body: unknown = {}) => app.request(path, { method: 'POST', headers, body: JSON.stringify(body) }),
});
/** Holds the model's answers until `open` is called. */
function gated(env: TestEnv) {
  let open!: () => void;
  const gate = new Promise<void>((r) => { open = r; });
  const fake = env.fake as unknown as { _generate: (...a: unknown[]) => Promise<unknown> };
  const original = fake._generate.bind(env.fake);
  let asked!: () => void;
  const waiting = new Promise<void>((r) => { asked = r; });
  fake._generate = async (...a) => { asked(); await gate; return original(...a); };
  return { open, waiting };
}

test('an old conversation after a server restart is what it was live: message, thinking, change; a new one knows the carousel and nothing of the talk', () => withApp([
  accent('Accent title'), 'It is in the accent colour now.', 'Seven slides.',
], async (env, app, to) => {
  const live = parseSse(await (await to.send('Make the headline stand out', { chat: 'talk-1', selection: { nodeId: 'n2' }, page: 'p1' })).text());
  // A second app on the same folder: the server was started again.
  const again = calls(appOf(env), env.projectId);
  const { turns } = await again.page('talk-1');
  expect(turns).toHaveLength(1);
  expect(turns[0]!.events).toEqual(live);
  expect(turns[0]).toMatchObject({ text: 'Make the headline stand out', about: { slide: { id: 'p1', no: 1 }, parts: [{ id: 'n2', name: 'Headline' }] } });
  expect(live.find((e) => e.type === 'agent_step')).toMatchObject({ agent: 'chat', thinking: 'The accent colour says it best.' });
  expect(live.find((e) => e.type === 'ops_applied')).toMatchObject({ label: 'Accent title', said: { applied: [expect.any(String)] } });
  expect((await again.list()).chats).toMatchObject([{ id: 'talk-1', name: 'Make the headline stand out', changes: 1 }]);

  await (await again.send('How many slides are there?', { chat: 'talk-2' })).text();
  const asked = String(env.fake.calls.at(-1)!.at(-1)!.content);
  expect(asked).toContain('Design outline');
  expect(asked).toContain('Recent chat: none');
  expect(asked).not.toContain('stand out');
  expect((await again.list()).chats.map((c) => c.id)).toEqual(['talk-2', 'talk-1']);
}));

test('the agent remembers the open conversation: what was said, and what was changed', () => withApp([accent('Accent title'), 'Done.', 'Yes.'], async (env, _app, to) => {
  await (await to.send('Accent headline please', { chat: 'c' })).text();
  await (await to.send('Is it better?', { chat: 'c' })).text();
  const asked = String(env.fake.calls.at(-1)!.at(-1)!.content);
  expect(asked).toMatch(/Changed earlier in this conversation: [^\n]*version 2: Accent title/);
  expect(asked).toContain('user: Accent headline please');
}));

test('stop: the answer nobody waits for is left, nothing changes, and the next message is taken at once', () => withApp(['Never said.'], async (env, app, to) => {
  const { waiting } = gated(env);
  const going = to.send('Make everything bolder', { chat: 'c' });
  await waiting;
  const { live } = await to.list();
  expect(live).toMatchObject({ chatId: 'c' });
  const busy = await to.send('And this', { chat: 'other' });
  expect([busy.status, await busy.json()]).toEqual([409, { error: 'busy', runId: live!.turnId, chatId: 'c' }]);
  expect((await app.request(`/api/projects/${env.projectId}/chats/c`, { method: 'DELETE' })).status).toBe(409);
  expect(await json(to.post(`/api/runs/${live!.turnId}/cancel`))).toMatchObject({ status: 'cancelled' });
  const events = parseSse(await (await going).text());
  expect(events.filter((e) => e.type === 'message_delta')).toEqual([{ type: 'message_delta', text: 'Stopped. Nothing was changed.' }]);
  expect(events.some((e) => e.type === 'error')).toBe(false);
  expect((await to.list()).live).toBeNull();
  expect((await env.rt.store.listVersions(env.projectId)).length).toBe(1);
}));

test('a page that comes back in the middle of a job joins it where it was', () => withApp(['All good.'], async (env, app, to) => {
  const { open, waiting } = gated(env);
  const going = to.send('Is it good?', { chat: 'c' });
  await waiting;
  const { live } = await to.list();
  // What is recorded so far, then the rest from there on.
  const [turn] = (await to.page('c')).turns;
  const seen = turn!.events.length;
  const rest = app.request(`/api/projects/${env.projectId}/turns/${live!.turnId}/events?from=${seen}`);
  open();
  const joined = [...turn!.events, ...parseSse(await (await rest).text())];
  expect(joined).toEqual(parseSse(await (await going).text()));
  // The same address after the job has ended.
  expect(parseSse(await (await app.request(`/api/projects/${env.projectId}/turns/${live!.turnId}/events?from=1`)).text())).toEqual(joined.slice(1));
}));

test('pictures go with the message: the agent sees them, and the conversation keeps them', () => withApp(['A nice tap.'], async (env, _app, to) => {
  const png = await env.rt.measurer.screenshot('<body style="margin:0;background:#c00">');
  const asset = await env.rt.store.saveAsset(env.projectId, { original: png, preview: png, ext: 'png' }, { mime: 'image/png', width: 1080, height: 1350, brightness: 0.4 });
  await (await to.send('What is on this?', { chat: 'c', pictures: [asset.id] })).text();
  const sent = JSON.stringify(env.fake.calls[0]!.at(-1)!.content);
  expect(sent).toContain('Pictures the user sent with this message');
  expect(sent).toContain('data:image/png;base64');
  expect((await to.page('c')).turns[0]).toMatchObject({ about: { pictures: [{ id: asset.id }] } });
  expect((await to.send('And this?', { pictures: ['nope'] })).status).toBe(400);
}));

test('a change taken back from its card stays marked, and a restored version is a line in the conversation', () => withApp([accent('Accent title'), 'Done.'], async (env, _app, to) => {
  const events = parseSse(await (await to.send('Accent headline', { chat: 'c' })).text());
  const { entryId } = (events.find((e) => e.type === 'ops_applied') as { result: { entryId: string } }).result;
  expect((await to.post(`/api/projects/${env.projectId}/ops/${entryId}/revert`)).status).toBe(200);
  await to.post(`/api/projects/${env.projectId}/versions/2/restore`);
  const page = await to.page('c');
  expect(page.undone).toEqual([entryId]);
  expect(page.turns.at(-1)).toMatchObject({ role: 'note', text: 'Version 2 restored' });
}));

test('making a carousel is one conversation: the idea, then a line for every answer with what the agents did for it', async () => {
  const empty = sampleDesign((d) => { for (const p of d.pages) (p.root as { children?: unknown[] }).children = []; d.claims = []; });
  const env = await teamEnv([saveFacts(), saveStory(), write()], { design: empty });
  try {
    const app = appOf(env);
    const to = calls(app, env.projectId);
    await (await to.send(TAP_NOTES, { chat: 'new' })).text();
    const { run } = await json<{ run: { runId: string } }>(app.request(`/api/projects/${env.projectId}/runs/active`));
    const looks = parseSse(await (await to.post(`/api/runs/${run.runId}/resume?chat=new`, { kind: 'approve_copy', action: 'approve', version: 1, edits: [] })).text());
    const { turns } = await to.page('new');
    expect(turns.map((x) => x.text.slice(0, 22))).toEqual([TAP_NOTES.slice(0, 22), 'You approved the words']);
    expect(turns[0]!.events.some((e) => e.type === 'interrupt' && e.kind === 'approve_copy')).toBe(true);
    expect(turns[1]!.events).toEqual(looks);
    const done = parseSse(await (await to.post(`/api/runs/${run.runId}/resume?chat=new`, { kind: 'pick_concept', action: 'pick', conceptId: 'c1' })).text());
    // The other slides are drawn at once: each step says for which.
    const slides = new Set(done.flatMap((e) => (e.type === 'agent_step' && e.slideId ? [e.slideId] : [])));
    expect([...slides].sort()).toEqual(['p3', 'p4']);
    expect((await to.list()).chats).toMatchObject([{ id: 'new', changes: 1 }]);
  } finally { await env.cleanup(); }
});
