import { Hono, type Context } from 'hono';
import { z } from 'zod';
import { activeRun, CHAT_ID, addEntry, answerLine, cancelRun, checkResume, continueRun, CopyEditsSchema, finishPolish, newRunId, openChat, projectOfRun, readTrace, resumeRun, saveWordsDraft, stoppedRun, type EventSink, type Jobs, type ResumeValue, type Runtime, wordsDraft, WordsDraftSchema } from '@vb/agent';
import { assertProjectId, PathError, type Storage } from '@vb/store';
import { streamJob } from './sse.ts';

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
      // `stopped`: a run a server stop broke off, which the user can continue.
      const run = await activeRun(store, id);
      const words = run?.status === 'interrupted' && run.interrupt?.kind === 'approve_copy' ? (run.interrupt.data as { storyline: { version: number } }).storyline : null;
      const draft = run && words ? await wordsDraft(store, id, run.runId, words.version) : null;
      return c.json({ run: run && draft ? { ...run, draft } : run, stopped: run ? null : await stoppedRun(store, id) });
    })
    // The words as the user is changing them, before "Approve".
    .put('/:id/runs/:runId/words', async (c) => {
      const { id, runId } = c.req.param();
      assertProjectId(id);
      assertRunId(runId);
      const draft = WordsDraftSchema.parse(await c.req.json());
      const run = await activeRun(store, id);
      if (run?.runId !== runId || run.interrupt?.kind !== 'approve_copy') return c.json({ error: 'not_waiting_for_that' }, 409);
      await saveWordsDraft(store, id, runId, draft);
      return c.json({ ok: true });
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

const ResumeBody: z.ZodType<ResumeValue> = z.union([
  z.object({ kind: z.literal('question'), answer: z.string().max(2000).nullable() }).strict(),
  z.object({ kind: z.literal('pick_concept'), action: z.literal('pick'), conceptId: z.string().regex(/^c\d{1,3}$/), designHash: z.string().regex(/^[0-9a-f]{64}$/).optional() }).strict(),
  z.object({ kind: z.literal('pick_concept'), action: z.literal('mix'), conceptId: z.string().regex(/^c\d{1,3}$/), coverOf: z.string().regex(/^c\d{1,3}$/) }).strict(),
  z.object({ kind: z.literal('pick_concept'), action: z.literal('more') }).strict(),
  z.object({ kind: z.literal('approve_copy'), action: z.literal('approve'), version: z.number().int().min(1), edits: CopyEditsSchema }).strict(),
  z.object({ kind: z.literal('approve_copy'), action: z.literal('change'), version: z.number().int().min(1), edits: CopyEditsSchema, comment: z.string().max(2000) }).strict(),
]);

/** POST /runs/:runId/resume answers an interrupt and streams events like /chat; POST /runs/:runId/cancel ends a run. */
export function runActionRoutes(rt: Runtime, jobs: Jobs): Hono {
  /** An answer or a continue as a turn of the conversation, with its own events; the run it goes on with keeps its own files. */
  const asTurn = async (c: Context, at: { projectId: string; runId: string; said: string }, work: (sink: EventSink) => Promise<unknown>) => {
    const working = () => { const j = jobs.active(at.projectId); return j && c.json({ error: 'busy', runId: j.turnId, chatId: j.chatId }, 409); };
    const refused = working();
    if (refused) return refused;
    const turnId = newRunId();
    // The conversation the card was answered in.
    const chatId = await openChat(rt.store, at.projectId, z.string().regex(CHAT_ID).optional().parse(c.req.query('chat')), at.said);
    const job = jobs.start(rt.store, { projectId: at.projectId, chatId, turnId, runId: at.runId }, async (sink) => {
      await addEntry(rt.store, at.projectId, chatId, { role: 'user', text: at.said, runId: turnId, button: true });
      await work(sink);
    });
    return job ? streamJob(c, jobs, job) : working()!;
  };
  return new Hono()
    .post('/runs/:runId/resume', async (c) => {
      const runId = c.req.param('runId');
      assertRunId(runId);
      const value = ResumeBody.parse(await c.req.json());
      const { projectId } = await checkResume(rt, runId, value);
      return asTurn(c, { projectId, runId, said: answerLine(value) }, (sink) => resumeRun(rt, runId, value, sink));
    })
    .post('/runs/:runId/continue', async (c) => {
      // A run a server stop broke off goes on from its last saved step. Only the user starts this: it spends money.
      const runId = c.req.param('runId');
      assertRunId(runId);
      const projectId = await projectOfRun(rt, runId);
      // Checked before the stream starts, so a refusal is an answer and not an empty stream.
      if ((await stoppedRun(rt.store, projectId))?.runId !== runId) return c.json({ error: 'not_stopped', runId }, 409);
      return asTurn(c, { projectId, runId, said: 'You continued the stopped work' }, (sink) => continueRun(rt, runId, sink));
    })
    .post('/runs/:runId/finish-polish', async (c) => {
      const runId = c.req.param('runId');
      assertRunId(runId);
      return c.json(await finishPolish(rt, runId));
    })
    .post('/runs/:runId/cancel', async (c) => {
      const runId = c.req.param('runId');
      assertRunId(runId);
      // A change in the chat has no record of its own: its job ends, and with it a carousel it was making.
      const job = jobs.find(runId);
      jobs.stop(runId);
      if (job && (!job.runId || job.runId === job.turnId)) return c.json({ runId, status: 'cancelled' });
      return c.json(await cancelRun(rt, job?.runId ?? runId));
    });
}
