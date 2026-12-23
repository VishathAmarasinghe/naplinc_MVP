import type { BaseMessage } from '@langchain/core/messages';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import brandJson from '../../../../workspace/brand.json' with { type: 'json' };
import { generateTool, registerAgentTool, unregisterAgentTool } from '@vb/agent';
import { loadBrand, type FactsLlm, type RunEvent } from '@vb/schema';
import { fakeMeasurer } from '../../../../packages/agent/test/fakeMeasurer.ts';
import { briefLlm, conceptsLlm, designLlm } from '../../../../packages/agent/test/graphState.ts';
import { sampleDesign, testEnv, type TestEnv } from '../../../../packages/agent/test/helpers.ts';
import { createApp } from '../app.ts';

// A whole run across restarts (with the vb4 P2.6 self-critique step): ~1 s alone, over 5 s on a loaded machine.
vi.setConfig({ testTimeout: 20_000 });

beforeAll(() => registerAgentTool(generateTool));
afterAll(() => unregisterAgentTool('generate'));

const empty = sampleDesign((d) => { for (const p of d.pages) (p.root as { children?: unknown[] }).children = []; d.claims = []; });
const factsLlm: FactsLlm = {
  facts: [{ claim: '62% reuse passwords', quote: '62% reuse the same password', sourceId: 's1', paragraphId: 'p1' }],
  conflicts: [], sourceRoles: [{ sourceId: 's1', role: 'original' }],
};
/** Designs by content; each first draft's self-critique (vb4 P2.6) keeps the page. */
const keepPage = { critique: [], verdict: 'keep', pages: [], usedFactIds: [] };
const route = (m: BaseMessage[]) => {
  const t = m.map((x) => String(x.content)).join('\n');
  return t.includes('## This task: look at your page and make it better') ? keepPage : /Design this single post/.test(t) ? designLlm() : undefined;
};
const parseSse = (text: string): RunEvent[] => text.split('\n').filter((l) => l.startsWith('data:')).map((l) => JSON.parse(l.slice(5)));
const json = { 'content-type': 'application/json' };
const appOf = (env: TestEnv) => createApp({ store: env.rt.store, brand: loadBrand(brandJson), runtime: env.rt });
/** A new runtime and app on the same workspace folder: a server restart. */
const restart = (env: TestEnv, responses: unknown[]) => testEnv({ workspace: env.root, design: empty, responses: responses as never, measurer: fakeMeasurer(), route });
const approve = { kind: 'approve_brief', brief: { audience: 'Office workers', coreMessage: 'One leaked password unlocks every account you reuse it on.' }, facts: [{ id: 'f1', approved: true, claim: '62% reuse passwords' }] };
const NOTES = 'A 2026 survey of office workers found 62% reuse the same password at work. ' + 'More words to make this a set of notes. '.repeat(5);

test('active run endpoint returns the interrupt payload after restart; resume and the concept pick survive restarts', async () => {
  const first = await testEnv({ design: empty, responses: [briefLlm(), factsLlm], measurer: fakeMeasurer(), route });
  const envs: TestEnv[] = [first];
  try {
    let app = appOf(first);
    const res = await app.request('/api/chat', { method: 'POST', headers: json, body: JSON.stringify({ projectId: first.projectId, message: NOTES, selection: null, format: 'single', engine: 'classic' }) });
    const events = parseSse(await res.text());
    expect(events.find((e) => e.type === 'interrupt')).toMatchObject({ kind: 'approve_brief' });

    // restart while the brief waits
    const second = await restart(first, [conceptsLlm()]);
    envs.push(second);
    app = appOf(second);
    const active = await (await app.request(`/api/projects/${first.projectId}/runs/active`)).json() as { run: { runId: string; status: string; interrupt: { kind: string; data: { facts: unknown[] } } } };
    expect(active.run).toMatchObject({ status: 'interrupted', interrupt: { kind: 'approve_brief' } });
    expect(active.run.interrupt.data.facts).toHaveLength(1);
    const runId = active.run.runId;

    const bad = await app.request(`/api/runs/${runId}/resume`, { method: 'POST', headers: json, body: JSON.stringify({ ...approve, facts: [{ id: 'f1', approved: true, claim: '62% reuse passwords, up from 40%' }] }) });
    expect(bad.status).toBe(400);
    expect(await bad.json()).toEqual({ error: 'claim_number_not_in_quote', factId: 'f1' });

    const resumed = parseSse(await (await app.request(`/api/runs/${runId}/resume`, { method: 'POST', headers: json, body: JSON.stringify(approve) })).text());
    expect(resumed.filter((e) => e.type === 'concept_ready')).toHaveLength(3);
    expect(resumed.find((e) => e.type === 'interrupt')).toMatchObject({ kind: 'pick_concept' });

    // restart while the concept cards wait (review focus 4)
    const third = await restart(first, []);
    envs.push(third);
    app = appOf(third);
    const cards = await (await app.request(`/api/projects/${first.projectId}/runs/active`)).json() as { run: { interrupt: { kind: string; data: { concepts: { id: string; thumbnail: string }[] } } } };
    expect(cards.run.interrupt.kind).toBe('pick_concept');
    expect(cards.run.interrupt.data.concepts.map((c) => c.id)).toEqual(['c1', 'c2', 'c3']);
    const thumb = await app.request(cards.run.interrupt.data.concepts[0]!.thumbnail);
    expect(thumb.status).toBe(200);
    const preview = await (await app.request(`/api/projects/${first.projectId}/concepts/c2`)).json() as { concept: { id: string }; design: { pages: unknown[] }; designHash: string; checks: { passed: boolean } };
    expect(preview.concept.id).toBe('c2');
    expect(preview.design.pages).toHaveLength(1);
    expect(preview.checks.passed).toBe(true);
    expect((await app.request(`/api/projects/${first.projectId}/concepts/c9`)).status).toBe(404);

    // "Use this" saves the design that was previewed or nothing (SYSTEM-CHANGES §10).
    const pick = (conceptId: string, hash: string) => app.request(`/api/runs/${runId}/resume`, { method: 'POST', headers: json, body: JSON.stringify({ kind: 'pick_concept', action: 'pick', conceptId, designHash: hash }) });
    expect(preview.designHash).toMatch(/^[0-9a-f]{64}$/);
    expect(cards.run.interrupt.data.concepts[1]!.thumbnail).toContain(`?v=${preview.designHash.slice(0, 12)}`);
    const other = await pick('c2', 'f'.repeat(64));
    expect(other.status).toBe(409);
    expect(await other.json()).toEqual({ error: 'concept_changed', conceptId: 'c2' });

    const done = parseSse(await (await pick('c2', preview.designHash)).text());
    expect(done.find((e) => e.type === 'ops_applied')).toBeTruthy();
    expect(done.at(-1)).toMatchObject({ type: 'run_status', runId, status: 'done' });
    expect(await (await app.request(`/api/projects/${first.projectId}/runs/active`)).json()).toEqual({ run: null, stopped: null });
    expect((await third.rt.store.loadDesign(first.projectId)).pages[0]!.root.children!.length).toBeGreaterThan(0);
  } finally { for (const e of envs.reverse()) await e.cleanup().catch(() => {}); }
});

test('cancel ends the run: no active run, and a resume is refused', async () => {
  const env = await testEnv({ design: empty, responses: [briefLlm(), factsLlm], measurer: fakeMeasurer(), route });
  try {
    const app = appOf(env);
    await (await app.request('/api/chat', { method: 'POST', headers: json, body: JSON.stringify({ projectId: env.projectId, message: NOTES, selection: null, format: 'single', engine: 'classic' }) })).text();
    const { run } = await (await app.request(`/api/projects/${env.projectId}/runs/active`)).json() as { run: { runId: string } };
    const cancelled = await app.request(`/api/runs/${run.runId}/cancel`, { method: 'POST' });
    expect(await cancelled.json()).toMatchObject({ runId: run.runId, status: 'cancelled' });
    expect(await (await app.request(`/api/projects/${env.projectId}/runs/active`)).json()).toEqual({ run: null, stopped: null });
    const res = await app.request(`/api/runs/${run.runId}/resume`, { method: 'POST', headers: json, body: JSON.stringify(approve) });
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ error: 'cancelled' });
    expect((await app.request('/api/runs/nope-123/resume', { method: 'POST', headers: json, body: JSON.stringify(approve) })).status).toBe(404);
    expect((await app.request('/api/runs/bad id!/cancel', { method: 'POST' })).status).toBe(400);
  } finally { await env.cleanup(); }
});
