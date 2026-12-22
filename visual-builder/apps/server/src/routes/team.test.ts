import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import brandJson from '../../../../workspace/brand.json' with { type: 'json' };
import { generateTool, readRunRecord, registerAgentTool, unregisterAgentTool } from '@vb/agent';
import { loadBrand, type RunEvent } from '@vb/schema';
import { sampleDesign } from '../../../../packages/agent/test/helpers.ts';
import { LETTER, saveCopy, saveFacts, TAP_NOTES, teamEnv, write, type TeamEnv } from '../../../../packages/agent/test/team.ts';
import { createApp } from '../app.ts';

vi.setConfig({ testTimeout: 30_000 });

beforeAll(() => registerAgentTool(generateTool));
afterAll(() => unregisterAgentTool('generate'));

/** Plan phase 5: the two agents through the server: the words card, Continue after a stop, and "Stop and keep this". */

const empty = sampleDesign((d) => { for (const p of d.pages) (p.root as { children?: unknown[] }).children = []; d.claims = []; });
const parseSse = (text: string): RunEvent[] => text.split('\n').filter((l) => l.startsWith('data:')).map((l) => JSON.parse(l.slice(5)));
const json = { 'content-type': 'application/json' };
const appOf = (env: TeamEnv) => createApp({ store: env.rt.store, brand: loadBrand(brandJson), runtime: env.rt });
type Active = { run: { runId: string; status: string; engine?: string; interrupt?: { kind: string; data: { copy: { version: number; headline: { id: string } } } } } | null; stopped: { runId: string } | null };

test('a chat message starts the two agents; the words card takes edits; a stopped run continues; finish-polish refuses a run that is not polishing', async () => {
  const env = await teamEnv([saveFacts(), saveCopy(), write(LETTER), saveCopy({ headline: { id: 'h1', text: 'One tap, three places', kind: 'headline', required: true, factIds: [], note: '' } }), write(LETTER)], { design: empty });
  try {
    const app = appOf(env);
    const events = parseSse(await (await app.request('/api/chat', { method: 'POST', headers: json, body: JSON.stringify({ projectId: env.projectId, message: TAP_NOTES, selection: null, format: 'single' }) })).text());
    expect(events.find((e) => e.type === 'interrupt')).toMatchObject({ kind: 'approve_copy' });
    expect(events.filter((e) => e.type === 'agent_step').map((e) => (e as { tool: string }).tool)).toEqual(['save_facts', 'save_copy', 'message_designer']);

    const active = await (await app.request(`/api/projects/${env.projectId}/runs/active`)).json() as Active;
    expect(active.run).toMatchObject({ status: 'interrupted', engine: 'team', interrupt: { kind: 'approve_copy', data: { copy: { version: 1 } } } });
    const runId = active.run!.runId;

    // Not polishing, and not stopped: both are refused with a reason.
    expect(await (await app.request(`/api/runs/${runId}/finish-polish`, { method: 'POST' })).json()).toMatchObject({ error: 'not_polishing' });
    const notStopped = await app.request(`/api/runs/${runId}/continue`, { method: 'POST' });
    expect(notStopped.status).toBe(409);
    expect(await notStopped.json()).toMatchObject({ error: 'not_stopped' });

    // A comment goes back to the content agent; an edit that is too long is refused before the run sees it.
    const tooLong = await app.request(`/api/runs/${runId}/resume`, { method: 'POST', headers: json, body: JSON.stringify({ kind: 'approve_copy', action: 'approve', version: 1, edits: [{ id: 'h1', text: 'x'.repeat(300) }] }) });
    expect(tooLong.status).toBe(400);
    const changed = parseSse(await (await app.request(`/api/runs/${runId}/resume`, { method: 'POST', headers: json, body: JSON.stringify({ kind: 'approve_copy', action: 'change', version: 1, edits: [], comment: 'Make the headline shorter.' }) })).text());
    expect(changed.filter((e) => e.type === 'interrupt').map((e) => (e as { kind: string }).kind)).toEqual(['approve_copy']);

    // A server stop broke the run off (recoverRuns marks it so): it shows as stopped, and Continue goes on from its last step.
    const record = (await readRunRecord(env.rt.store, env.projectId, runId))!;
    await env.rt.store.writeProjectFile(env.projectId, `runs/${runId}/run.json`, JSON.stringify({ ...record, status: 'stopped' }));
    const stopped = await (await app.request(`/api/projects/${env.projectId}/runs/active`)).json() as Active;
    expect(stopped).toMatchObject({ run: null, stopped: { runId } });
    const continued = parseSse(await (await app.request(`/api/runs/${runId}/continue`, { method: 'POST' })).text());
    expect(continued.filter((e) => e.type === 'run_status').map((e) => (e as { status: string }).status)).toEqual(['running', 'interrupted']);
    expect((await readRunRecord(env.rt.store, env.projectId, runId))!).toMatchObject({ status: 'interrupted', restarts: 1 });
  } finally { await env.cleanup(); }
});
