import { Hono, type Context } from 'hono';
import { z } from 'zod';
import { DesignSchema, newDesign, OpBatchSchema, type OpBatch } from '@vb/schema';
import { applyBatch, NotFoundError, withProjectLock, type ApplyBatchResult } from '@vb/store';
import { BadRequest, type AppDeps } from '../app.ts';

const CreateBody = z.object({
  name: z.string().trim().min(1).max(80),
  format: z.literal('carousel').default('carousel'),
  design: z.unknown().optional(),
}).strict();

async function body(c: Context): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    throw new BadRequest('body must be JSON');
  }
}

function batchResponse(c: Context, r: ApplyBatchResult) {
  if (r.status === 409) return c.json({ error: 'stale', latest: r.latest }, 409);
  if (r.status === 400) return c.json({ error: 'invalid', skipped: r.skipped }, 400);
  return c.json({ ...r.result, design: r.design }, 200);
}

export function projectRoutes(deps: AppDeps): Hono {
  const { store } = deps;
  const blockOpts = deps.validateBlock ? { validateBlock: deps.validateBlock } : {};
  const app = new Hono();

  app.get('/', async (c) => c.json(await store.listProjects()));

  app.post('/', async (c) => {
    const input = CreateBody.parse(await body(c));
    let design = newDesign(deps.brand, input.format);
    if (input.design !== undefined) {
      const parsed = DesignSchema.safeParse(input.design);
      if (!parsed.success) return c.json({ error: 'invalid', issues: parsed.error.issues }, 400);
      if (parsed.data.format.kind !== input.format) {
        return c.json({ error: 'invalid', issues: [{ path: ['design', 'format', 'kind'], message: `design is ${parsed.data.format.kind}, not ${input.format}` }] }, 400);
      }
      design = parsed.data;
    }
    return c.json(await store.createProject({ name: input.name, design }), 201);
  });

  app.get('/:id', async (c) => {
    const id = c.req.param('id');
    const meta = await store.getProject(id);
    const [design, assets] = await Promise.all([store.loadDesign(id), store.listAssets(id)]);
    return c.json({ meta, design, assets });
  });

  app.post('/:id/ops', async (c) => {
    const id = c.req.param('id');
    await store.getProject(id);
    const batch = OpBatchSchema.parse(await body(c)) as OpBatch;
    return batchResponse(c, await applyBatch(store, id, batch, blockOpts));
  });

  app.get('/:id/ops', async (c) => c.json(await store.readOpsLog(c.req.param('id'))));

  app.post('/:id/ops/:entryId/revert', async (c) => {
    const id = c.req.param('id');
    const entryId = c.req.param('entryId');
    const meta = await store.getProject(id);
    const entry = (await store.readOpsLog(id)).find((e) => e.id === entryId);
    if (!entry) throw new NotFoundError(`entry ${entryId} not found`);
    const batch: OpBatch = { baseVersion: meta.head, author: 'user', ops: entry.inverse, label: `Undo ${entry.label ?? entryId}` };
    // Undoing the agent's change is not a hand edit: it must not lock those fields against the agent.
    return batchResponse(c, await applyBatch(store, id, batch, { ...blockOpts, tolerateConflicts: true, autoLock: entry.author !== 'agent' }));
  });

  for (const action of ['undo', 'redo'] as const) {
    app.post(`/:id/${action}`, async (c) => {
      const id = c.req.param('id');
      await store.getProject(id);
      const r = await withProjectLock(store, id, () => store[action](id));
      if (!r) return c.json({ error: `nothing_to_${action}` }, 409);
      return c.json(r);
    });
  }

  app.get('/:id/versions', async (c) => c.json(await store.listVersions(c.req.param('id'))));

  app.post('/:id/versions/:n/restore', async (c) => {
    const id = c.req.param('id');
    const n = Number(c.req.param('n'));
    if (!Number.isInteger(n) || n < 1) throw new BadRequest('version must be a positive integer');
    await store.getProject(id);
    return c.json(await withProjectLock(store, id, () => store.restoreVersion(id, n)));
  });

  return app;
}
