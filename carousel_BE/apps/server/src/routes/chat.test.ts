import { afterAll, expect, test } from 'vitest';
import brandJson from '../../../../workspace/brand.json' with { type: 'json' };
import { FakeToolTurn, readChat, type FakeResponse } from '@vb/agent';
import { loadBrand, type RunEvent } from '@vb/schema';
import { closeSharedMeasurer, testEnv, type TestEnv } from '../../../../packages/agent/test/helpers.ts';
import { testLibrary } from '../../../../packages/agent/test/templates.ts';
import { createApp } from '../app.ts';

afterAll(closeSharedMeasurer);

const withApp = async (responses: FakeResponse[], fn: (env: TestEnv, app: ReturnType<typeof createApp>) => Promise<void>) => {
  const env = await testEnv({ responses });
  try { await fn(env, createApp({ store: env.rt.store, brand: loadBrand(brandJson), runtime: env.rt })); } finally { await env.cleanup(); }
};
const post = (app: ReturnType<typeof createApp>, body: unknown, signal?: AbortSignal) =>
  app.request('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal });
const parseSse = (text: string): RunEvent[] => text.split('\n').filter((l) => l.startsWith('data:')).map((l) => JSON.parse(l.slice(5)));
const waitFor = async (check: () => Promise<boolean>, ms = 10000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await check()) return; await new Promise((r) => setTimeout(r, 50)); }
  throw new Error('timed out');
};

test('POST /api/chat streams RunEvents as SSE data lines ending with done', () => withApp(['Hello! Select a part to edit.'], async (env, app) => {
  const res = await post(app, { projectId: env.projectId, message: 'hi', selection: null, format: 'carousel' });
  expect(res.status).toBe(200);
  expect(res.headers.get('content-type')).toContain('text/event-stream');
  const events = parseSse(await res.text());
  expect(events.map((e) => e.type)).toEqual(['run_status', 'message_delta', 'cost_update', 'done', 'run_status']);
  const runId = (await readChat(env.rt.store, env.projectId))[0]!.runId;
  expect(runId).toMatch(/^r[0-9a-z]+-[0-9a-z]{4}$/);
  expect(events[0]).toEqual({ type: 'run_status', runId, status: 'running' });
  expect(events.at(-1)).toEqual({ type: 'run_status', runId, status: 'done' });
  const log = await (await app.request(`/api/projects/${env.projectId}/runs/${runId}/events`)).json() as RunEvent[];
  expect(log.map((e) => e.type)).toEqual(['run_status', 'message_delta', 'cost_update', 'done', 'run_status']);
  const chat = await (await app.request(`/api/projects/${env.projectId}/chat`)).json() as { role: string; text: string }[];
  expect(chat.map((m) => [m.role, m.text])).toEqual([['user', 'hi'], ['assistant', 'Hello! Select a part to edit.']]);
}));

test('second message while a run is active -> 409 busy', () => withApp(['done'], async (env, app) => {
  // Hold the first run's model call until the second request has been answered.
  let release!: () => void;
  const gate = new Promise<void>((r) => { release = r; });
  const fake = env.fake as unknown as { _generate: (...a: unknown[]) => Promise<unknown> };
  const original = fake._generate.bind(env.fake);
  fake._generate = async (...a: unknown[]) => { await gate; return original(...a); };
  const first = post(app, { projectId: env.projectId, message: 'look at it', selection: null, format: 'carousel' });
  await waitFor(async () => (await readChat(env.rt.store, env.projectId)).length > 0);
  const second = await post(app, { projectId: env.projectId, message: 'again', selection: null, format: 'carousel' });
  expect(second.status).toBe(409);
  expect(await second.json()).toMatchObject({ error: 'busy' });
  release();
  expect(parseSse(await (await first).text()).at(-1)).toMatchObject({ type: 'run_status', status: 'done' });
}));

test('client abort mid-stream: run completes, the version is saved and chat.jsonl has the assistant reply', () => withApp([
  // a colour change moves nothing, so no design review runs (bolder text is wider since Outfit 800 is installed)
  new FakeToolTurn([{ name: 'apply_edit', args: { summary: 'Accent', ops: [{ op: 'set', id: 'n2', path: 'style.color', valueJson: '"$accent"' }] } }]),
  new FakeToolTurn([{ name: 'check_layout', args: { pages: [] } }]),
  'Made it bolder.',
], async (env, app) => {
  const ac = new AbortController();
  const res = await post(app, { projectId: env.projectId, message: 'make this bolder', selection: { nodeId: 'n2' }, format: 'carousel' }, ac.signal);
  const reader = res.body!.getReader();
  await reader.read();
  ac.abort();
  await reader.cancel().catch(() => {});
  await waitFor(async () => (await readChat(env.rt.store, env.projectId)).some((m) => m.role === 'assistant'));
  expect((await readChat(env.rt.store, env.projectId)).at(-1)!.text).toBe('Made it bolder.');
  expect((await env.rt.store.listVersions(env.projectId)).length).toBe(2);
}), 30000);

test('shots route serves a saved PNG and rejects "../x.png"; the list route reads the shot index', () => withApp([], async (env, app) => {
  await env.rt.store.writeProjectFile(env.projectId, 'runs/r1/shots/1-p1.png', Buffer.from([137, 80, 78, 71]));
  expect(await (await app.request(`/api/projects/${env.projectId}/runs/r1/shots`)).json()).toEqual([]);
  await env.rt.store.appendProjectLine(env.projectId, 'runs/r1/shots.jsonl', { name: '1-p1.png', pageId: 'p1' });
  expect(await (await app.request(`/api/projects/${env.projectId}/runs/r1/shots`)).json()).toEqual([{ name: '1-p1.png', pageId: 'p1' }]);
  const ok = await app.request(`/api/projects/${env.projectId}/runs/r1/shots/1-p1.png`);
  expect(ok.status).toBe(200);
  expect(ok.headers.get('content-type')).toBe('image/png');
  expect((await app.request(`/api/projects/${env.projectId}/runs/r1/shots/..%2Fx.png`)).status).toBe(400);
  expect((await app.request(`/api/projects/${env.projectId}/runs/r1/shots/2-p9.png`)).status).toBe(404);
}));

test('the user\'s choices about the look are checked before anything is paid', () => withApp([], async (env, app) => {
  env.rt.templates = testLibrary();
  const look = async (l: object) => {
    const res = await post(app, { projectId: env.projectId, message: 'A carousel about taps', selection: null, format: 'carousel', look: l });
    return [res.status, ((await res.json()) as { message?: string }).message];
  };
  expect(await look({ template: 'no-such-one' })).toEqual([400, 'There is no template "no-such-one"']);
  expect(await look({ template: 'beige-line-art', templates: 'none' })).toEqual([400, expect.stringContaining('choose one of the two')]);
  expect(await look({ logo: 'a9' })).toEqual([400, 'There is no uploaded picture "a9" in this project']);
  expect((await look({ colors: { bg: '#FFFFFF', ink: '#EEEEEE', accent: '#FF0000' } }))[0]).toBe(400);
  expect((await look({ fonts: { heading: { family: 'Comic Sans', weight: 400 } } }))[0]).toBe(400);
  expect(env.fake.calls).toHaveLength(0);
  expect(await readChat(env.rt.store, env.projectId)).toEqual([]);
}));
