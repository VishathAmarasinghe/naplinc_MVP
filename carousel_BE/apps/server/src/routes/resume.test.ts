import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import brandJson from '../../../../workspace/brand.json' with { type: 'json' };
import { generateTool, readRunRecord, registerAgentTool, unregisterAgentTool } from '@vb/agent';
import { loadBrand, type RunEvent } from '@vb/schema';
import { sampleDesign } from '../../../../packages/agent/test/helpers.ts';
import { saveFacts, saveStory, TAP_NOTES, teamEnv, write, type TeamEnv } from '../../../../packages/agent/test/team.ts';
import { createApp } from '../app.ts';

vi.setConfig({ testTimeout: 30_000 });
beforeAll(() => registerAgentTool(generateTool));
afterAll(() => unregisterAgentTool('generate'));

const empty = sampleDesign((d) => { for (const p of d.pages) (p.root as { children?: unknown[] }).children = []; d.claims = []; });
const parseSse = (text: string): RunEvent[] => text.split('\n').filter((l) => l.startsWith('data:')).map((l) => JSON.parse(l.slice(5)));
const headers = { 'content-type': 'application/json' };
const appOf = (env: TeamEnv) => createApp({ store: env.rt.store, brand: loadBrand(brandJson), runtime: env.rt });
type App = ReturnType<typeof appOf>;
const post = (app: App, path: string, body?: unknown) => app.request(path, { method: 'POST', headers, ...(body ? { body: JSON.stringify(body) } : {}) });
const approve = { kind: 'approve_copy', action: 'approve', version: 1, edits: [] };
type Active = { run: { runId: string; status: string; interrupt: { kind: string; data: { facts?: unknown[]; storyline?: { slides: unknown[] }; slides?: { id: string }[]; concepts?: { id: string; thumbnail: string; pictures: Record<string, string> }[] } } } | null };

test('a run survives server restarts at the storyline and at the picker; "Use this" saves the design that was previewed or nothing', async () => {
  const first = await teamEnv([saveFacts(), saveStory(), write()], { design: empty });
  const envs: TeamEnv[] = [first];
  /** A new runtime and app on the same workspace folder: a server restart. */
  const restart = async () => { const e = await teamEnv([], { workspace: first.root, design: empty }); envs.push(e); return appOf(e); };
  const active = async (app: App) => (await (await app.request(`/api/projects/${first.projectId}/runs/active`)).json()) as Active;
  try {
    const events = parseSse(await (await post(appOf(first), '/api/chat', { projectId: first.projectId, message: TAP_NOTES, selection: null, format: 'carousel' })).text());
    expect(events.find((e) => e.type === 'interrupt')).toMatchObject({ kind: 'approve_copy' });

    let app = await restart();
    const { run } = await active(app);
    expect(run).toMatchObject({ status: 'interrupted', interrupt: { kind: 'approve_copy', data: { storyline: { slides: { length: 4 } }, facts: { length: 2 } } } });
    // What the user changes in the words is kept while they type, for this version of the words only.
    const keep = (version: number, runId = run!.runId) => app.request(`/api/projects/${first.projectId}/runs/${runId}/words`, { method: 'PUT', headers, body: JSON.stringify({ version, edits: [{ id: 'h1', text: 'Mine' }] }) });
    expect((await keep(1)).status).toBe(200);
    expect((await active(app)).run).toMatchObject({ draft: { version: 1, edits: [{ id: 'h1', text: 'Mine' }] } });
    await keep(7);
    expect((await active(app)).run).not.toHaveProperty('draft');
    expect((await keep(1, 'another')).status).toBe(409);
    const resume = (body: unknown) => post(app, `/api/runs/${run!.runId}/resume`, body);
    const stale = await resume({ ...approve, version: 2 });
    expect([stale.status, await stale.json()]).toEqual([409, expect.objectContaining({ error: 'copy_changed' })]);
    const resumed = parseSse(await (await resume(approve)).text());
    expect(resumed.filter((e) => e.type === 'concept_ready')).toHaveLength(3);

    app = await restart();
    const cards = (await active(app)).run!.interrupt;
    expect(cards).toMatchObject({ kind: 'pick_concept', data: { concepts: [{ id: 'c1' }, { id: 'c2' }, { id: 'c3' }] } });
    expect((await app.request(cards.data.concepts![0]!.thumbnail)).status).toBe(200);
    // Every slide by name, and a picture of each that is drawn.
    expect(cards.data.slides!.map((x) => x.id)).toEqual(['p1', 'p2', 'p3', 'p4']);
    const shots = cards.data.concepts![0]!.pictures;
    expect(Object.keys(shots)).toEqual(['p1', 'p2']);
    for (const url of Object.values(shots)) expect((await app.request(url)).status).toBe(200);
    const preview = (await (await app.request(`/api/projects/${first.projectId}/concepts/c2`)).json()) as { concept: { id: string }; design: { pages: unknown[] }; designHash: string };
    expect(preview).toMatchObject({ concept: { id: 'c2' }, design: { pages: { length: 2 } }, designHash: expect.stringMatching(/^[0-9a-f]{64}$/) });
    expect((await app.request(`/api/projects/${first.projectId}/concepts/c9`)).status).toBe(404);
    const pick = (designHash: string) => resume({ kind: 'pick_concept', action: 'pick', conceptId: 'c2', designHash });
    const other = await pick('f'.repeat(64));
    expect([other.status, await other.json()]).toEqual([409, { error: 'concept_changed', conceptId: 'c2' }]);
    const done = parseSse(await (await pick(preview.designHash)).text());
    expect(done.at(-1)).toMatchObject({ type: 'run_status', status: 'done' });
    expect(await readRunRecord(envs.at(-1)!.rt.store, first.projectId, run!.runId)).toMatchObject({ polishing: 'c2', drawing: { conceptId: 'c2', slides: { length: 4 }, pictures: { p1: expect.any(String), p2: expect.any(String) } } });
    expect(await active(app)).toEqual({ run: null, stopped: null });
    expect((await envs.at(-1)!.rt.store.loadDesign(first.projectId)).pages.map((p) => p.root.children!.length > 0)).toEqual([true, true, true, true]);
  } finally { for (const e of envs.reverse()) await e.cleanup().catch(() => {}); }
});

test('cancel ends the run: no active run, and a resume is refused', async () => {
  const env = await teamEnv([saveFacts(), saveStory(), write()], { design: empty });
  try {
    const app = appOf(env);
    await (await post(app, '/api/chat', { projectId: env.projectId, message: TAP_NOTES, selection: null })).text();
    const { run } = (await (await app.request(`/api/projects/${env.projectId}/runs/active`)).json()) as Active;
    expect(await (await post(app, `/api/runs/${run!.runId}/cancel`)).json()).toMatchObject({ runId: run!.runId, status: 'cancelled' });
    expect(await (await app.request(`/api/projects/${env.projectId}/runs/active`)).json()).toEqual({ run: null, stopped: null });
    const res = await post(app, `/api/runs/${run!.runId}/resume`, approve);
    expect([res.status, await res.json()]).toEqual([409, expect.objectContaining({ error: 'cancelled' })]);
    expect((await post(app, '/api/runs/nope-123/resume', approve)).status).toBe(404);
    expect((await post(app, '/api/runs/bad id!/cancel')).status).toBe(400);
  } finally { await env.cleanup(); }
});
