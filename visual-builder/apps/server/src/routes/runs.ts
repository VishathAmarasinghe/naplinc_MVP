import { Hono } from 'hono';
import { readTrace } from '@vb/agent';
import { assertProjectId, PathError, type Storage } from '@vb/store';

export const RUN_ID = /^[A-Za-z0-9_-]{1,64}$/;

export function assertRunId(runId: string): void {
  if (!RUN_ID.test(runId)) throw new PathError(`invalid run id "${runId}"`);
}

/** Run records: GET /:id/runs/:runId/trace. */
export function runRoutes(store: Storage): Hono {
  return new Hono().get('/:id/runs/:runId/trace', async (c) => {
    const id = c.req.param('id');
    const runId = c.req.param('runId');
    assertProjectId(id);
    assertRunId(runId);
    return c.json(await readTrace(store, id, runId));
  });
}
