import { Hono } from 'hono';
import { z } from 'zod';
import { activeRun, cancelRun, checkResume, continueRun, finishPolish, projectOfRun, readTrace, resumeRun, stoppedRun, type ResumeValue, type RunRegistry, type Runtime } from '@vb/agent';
import { assertProjectId, PathError, type Storage } from '@vb/store';
import { streamRun } from './sse.ts';

export const RUN_ID = /^[A-Za-z0-9_-]{1,64}$/;

export function assertRunId(runId: string): void {
  if (!RUN_ID.test(runId)) throw new PathError(`invalid run id "${runId}"`);
}

async function readJsonLines(store: Storage, id: string, path: string): Promise<unknown[]> {
  const buf = await store.readProjectFile(id, path);
  if (!buf) return [];
  return buf.toString('utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l) as unknown);
}

const SHOT = /^\d+-[\w-]+\.png$/;

/** Run records: GET /:id/runs/:runId/trace and the agent's screenshots /:id/runs/:runId/shots/:name. */
export function runRoutes(store: Storage): Hono {
  return new Hono()
    .get('/:id/runs/active', async (c) => {
      const id = c.req.param('id');
      assertProjectId(id);
      // `stopped`: a two-agent run a server stop broke off, which the user can continue.
      const run = await activeRun(store, id);
      return c.json({ run, stopped: run ? null : await stoppedRun(store, id) });
    })
    .get('/:id/runs/:runId/trace', async (c) => {
      const id = c.req.param('id');
      const runId = c.req.param('runId');
      assertProjectId(id);
      assertRunId(runId);
      return c.json(await readTrace(store, id, runId));
    })
    .get('/:id/runs/:runId/events', async (c) => {
      const id = c.req.param('id');
      const runId = c.req.param('runId');
      assertProjectId(id);
      assertRunId(runId);
      return c.json(await readJsonLines(store, id, `runs/${runId}/events.jsonl`));
    })
    .get('/:id/runs/:runId/shots', async (c) => {
      const id = c.req.param('id');
      const runId = c.req.param('runId');
      assertProjectId(id);
      assertRunId(runId);
      return c.json(await readJsonLines(store, id, `runs/${runId}/shots.jsonl`));
    })
    .get('/:id/chat', async (c) => {
      const id = c.req.param('id');
      assertProjectId(id);
      return c.json(await readJsonLines(store, id, 'chat.jsonl'));
    })
    .get('/:id/runs/:runId/shots/:name', async (c) => {
      const id = c.req.param('id');
      const runId = c.req.param('runId');
      const name = c.req.param('name');
      assertProjectId(id);
      assertRunId(runId);
      if (!SHOT.test(name)) throw new PathError(`invalid screenshot name "${name}"`);
      const buf = await store.readProjectFile(id, `runs/${runId}/shots/${name}`);
      if (!buf) return c.json({ error: 'not_found' }, 404);
      return c.body(new Uint8Array(buf), 200, { 'content-type': 'image/png', 'x-content-type-options': 'nosniff', 'cache-control': 'no-cache' });
    });
}

const CopyEditBody = z.object({ id: z.string().min(1).max(40), text: z.string().max(400) }).strict();
const FactEdit = z.object({ id: z.string().min(1), approved: z.boolean(), claim: z.string().min(1).max(300) }).strict();
const ResumeBody: z.ZodType<ResumeValue> = z.union([
  z.object({ kind: z.literal('question'), answer: z.string().max(2000).nullable() }).strict(),
  z.object({
    kind: z.literal('approve_brief'),
    brief: z.object({ audience: z.string().min(1).max(200), coreMessage: z.string().min(1).max(140) }).strict(),
    facts: z.array(FactEdit).max(100),
  }).strict(),
  z.object({ kind: z.literal('pick_concept'), action: z.literal('pick'), conceptId: z.string().regex(/^c\d{1,3}$/), designHash: z.string().regex(/^[0-9a-f]{64}$/).optional() }).strict(),
  z.object({ kind: z.literal('pick_concept'), action: z.literal('more') }).strict(),
  z.object({ kind: z.literal('approve_copy'), action: z.literal('approve'), version: z.number().int().min(1), edits: z.array(CopyEditBody).max(40) }).strict(),
  z.object({ kind: z.literal('approve_copy'), action: z.literal('change'), version: z.number().int().min(1), edits: z.array(CopyEditBody).max(40), comment: z.string().max(2000) }).strict(),
]);

/** POST /runs/:runId/resume answers an interrupt and streams events like /chat; POST /runs/:runId/cancel ends a run. */
export function runActionRoutes(rt: Runtime, registry: RunRegistry): Hono {
  return new Hono()
    .post('/runs/:runId/resume', async (c) => {
      const runId = c.req.param('runId');
      assertRunId(runId);
      const value = ResumeBody.parse(await c.req.json());
      const { projectId } = await checkResume(rt, runId, value);
      const busy = registry.active(projectId);
      if (busy) return c.json({ error: 'busy', runId: busy }, 409);
      registry.begin(projectId, runId, 'generate');
      return streamRun(c, rt, projectId, runId, async (sink) => { await resumeRun(rt, runId, value, sink); }, () => registry.end(projectId, runId));
    })
    .post('/runs/:runId/continue', async (c) => {
      // A two-agent run a server stop broke off goes on from its last saved step. Only the user starts this: it spends money.
      const runId = c.req.param('runId');
      assertRunId(runId);
      const projectId = await projectOfRun(rt, runId);
      // Checked before the stream starts, so a refusal is an answer and not an empty stream.
      if ((await stoppedRun(rt.store, projectId))?.runId !== runId) return c.json({ error: 'not_stopped', runId }, 409);
      const busy = registry.active(projectId);
      if (busy) return c.json({ error: 'busy', runId: busy }, 409);
      registry.begin(projectId, runId, 'generate');
      return streamRun(c, rt, projectId, runId, async (sink) => { await continueRun(rt, runId, sink); }, () => registry.end(projectId, runId));
    })
    .post('/runs/:runId/finish-polish', async (c) => {
      const runId = c.req.param('runId');
      assertRunId(runId);
      return c.json(await finishPolish(rt, runId));
    })
    .post('/runs/:runId/cancel', async (c) => {
      const runId = c.req.param('runId');
      assertRunId(runId);
      return c.json(await cancelRun(rt, runId));
    });
}
