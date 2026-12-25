import { Hono, type Context } from 'hono';
import { z } from 'zod';
import { activeRun, serverRenderCtx } from '@vb/agent';
import { toJpeg } from '@vb/assets';
import { deepEqual } from '@vb/ops';
import { renderPage } from '@vb/renderer';
import { DesignSchema, newDesign, OpBatchSchema, type Design, type OpBatch } from '@vb/schema';
import { applyBatch, NotFoundError, withProjectLock, type ApplyBatchResult } from '@vb/store';
import { BadRequest, type AppDeps } from '../app.ts';

const CreateBody = z.object({
  name: z.string().trim().min(1).max(80),
  format: z.enum(['single', 'carousel']),
  design: z.unknown().optional(),
}).strict();

const NameBody = z.object({ name: z.string().trim().min(1).max(80) }).strict();
const COPY = ' (copy)';

/** The version the sender saw: with it, an undo that is sent again after a lost answer does not undo a second step. */
const StepBody = z.object({ from: z.number().int().min(1).optional() }).strict();

/** The page that shows best what a version changed: the first one that is new or different, else the first. */
function changedPage(before: Design | null, after: Design): string {
  const was = new Map((before?.pages ?? []).map((p) => [p.id, p]));
  const sameLook = before && deepEqual([before.tokens, before.fonts], [after.tokens, after.fonts]);
  return (sameLook ? after.pages.find((p) => !deepEqual(was.get(p.id), p)) : undefined)?.id ?? after.pages[0]!.id;
}

async function optionalBody(c: Context): Promise<unknown> {
  const text = await c.req.text();
  if (!text.trim()) return {};
  try { return JSON.parse(text); } catch { throw new BadRequest('body must be JSON'); }
}

async function body(c: Context): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    throw new BadRequest('body must be JSON');
  }
}

function batchResponse(c: Context, r: ApplyBatchResult) {
  if (r.status === 409) return c.json({ error: 'stale', latest: r.latest, meta: r.meta }, 409);
  if (r.status === 400) return c.json({ error: 'invalid', skipped: r.skipped }, 400);
  return c.json({ ...r.result, design: r.design, meta: r.meta, ...(r.repeated ? { repeated: true } : {}) }, 200);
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

  app.patch('/:id', async (c) => {
    const id = c.req.param('id');
    const { name } = NameBody.parse(await body(c));
    return c.json(await withProjectLock(store, id, () => store.renameProject(id, name)));
  });

  app.post('/:id/copy', async (c) => {
    const id = c.req.param('id');
    const { name } = NameBody.partial().parse(await optionalBody(c));
    const meta = await store.getProject(id);
    return c.json(await withProjectLock(store, id, () => store.copyProject(id, name ?? `${meta.name.slice(0, 80 - COPY.length)}${COPY}`)), 201);
  });

  // Into the bin, for BIN_DAYS. A post the agents work on stays.
  app.delete('/:id', async (c) => {
    const id = c.req.param('id');
    await store.getProject(id);
    if ((await activeRun(store, id))?.status === 'running') return c.json({ error: 'busy', message: 'The agents are working on this post. Stop them first.' }, 409);
    return c.json(await withProjectLock(store, id, () => store.binProject(id, true)));
  });

  app.post('/:id/unbin', async (c) => {
    const id = c.req.param('id');
    return c.json(await withProjectLock(store, id, () => store.binProject(id, false)));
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
      const { from } = StepBody.parse(await optionalBody(c));
      const r = await withProjectLock(store, id, async () => {
        const meta = await store.getProject(id);
        return from !== undefined && meta.head !== from ? { stale: meta } : store[action](id);
      });
      if (r && 'stale' in r) return c.json({ error: 'stale', latest: await store.loadDesign(id), meta: r.stale }, 409);
      if (!r) return c.json({ error: `nothing_to_${action}` }, 409);
      return c.json(r);
    });
  }

  app.get('/:id/versions', async (c) => c.json(await store.listVersions(c.req.param('id'))));

  const versionOf = (c: Context) => {
    const n = Number(c.req.param('n'));
    if (!Number.isInteger(n) || n < 1) throw new BadRequest('version must be a positive integer');
    return n;
  };

  // What a version looked like, on the page it changed. A version never changes, so its picture is drawn once.
  app.get('/:id/versions/:n/picture', async (c) => {
    const id = c.req.param('id')!;
    const n = versionOf(c);
    const rt = deps.runtime;
    if (!rt) return c.json({ error: 'not_found' }, 404);
    const file = `thumbs/versions/${n}.jpg`;
    let picture = await store.readProjectFile(id, file);
    if (!picture) {
      const design = await store.loadVersion(id, n);
      const before = n > 1 ? await store.loadVersion(id, n - 1).catch(() => null) : null;
      picture = await toJpeg(await rt.measurer.screenshot(renderPage(design, changedPage(before, design), await serverRenderCtx(rt, id, 'thumbnail'))), 78, 320);
      await store.writeProjectFile(id, file, picture);
    }
    return c.body(new Uint8Array(picture), 200, { 'content-type': 'image/jpeg', 'x-content-type-options': 'nosniff', 'cache-control': 'private, max-age=31536000, immutable' });
  });

  app.post('/:id/versions/:n/restore', async (c) => {
    const id = c.req.param('id')!;
    const n = versionOf(c);
    await store.getProject(id);
    return c.json(await withProjectLock(store, id, () => store.restoreVersion(id, n)));
  });

  return app;
}
