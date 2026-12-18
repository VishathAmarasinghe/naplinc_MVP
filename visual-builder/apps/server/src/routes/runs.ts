import { Hono } from 'hono';
import { readTrace } from '@vb/agent';
import { assertProjectId, PathError, type Storage } from '@vb/store';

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
