import { Hono, type Context } from 'hono';
import { z } from 'zod';
import { activeRun, madeLook, readSlides, serverRenderCtx, slidesAfter, stoppedRun } from '@vb/agent';
import { toJpeg } from '@vb/assets';
import { deepEqual, sheetAfter } from '@vb/ops';
import { renderPage } from '@vb/renderer';
import { DesignSchema, newDesign, OpBatchSchema, StyleSheetSchema, type Design, type OpBatch, type Operation, type ProjectMeta } from '@vb/schema';
import { applyBatch, NotFoundError, withProjectLock, type ApplyBatchResult, type Storage } from '@vb/store';
import { BadRequest, type AppDeps } from '../app.ts';

const CreateBody = z.object({
  name: z.string().trim().min(1).max(80),
  format: z.literal('carousel').default('carousel'),
  design: z.unknown().optional(),
}).strict();

const RenameBody = z.object({ name: z.string().trim().min(1).max(80) }).strict();
const CopyBody = z.object({ name: z.string().trim().min(1).max(80).optional() }).strict();
/** The version the sender saw: with it, an undo that is sent again after a lost answer does not undo a second step. */
const StepBody = z.object({ from: z.number().int().min(1).optional() }).strict();

/** `making`: agents at work. `waiting`: they need an answer. `stopped`: a server stop broke the run off. `empty`: nothing drawn yet. */
export type ProjectState = 'making' | 'waiting' | 'stopped' | 'empty' | 'ready';

async function projectInfo(store: Storage, meta: ProjectMeta) {
  const [run, stopped, saved] = await Promise.all([activeRun(store, meta.id), stoppedRun(store, meta.id), store.readProjectFile(meta.id, 'design.json')]);
  const design = saved ? (JSON.parse(saved.toString('utf8')) as Design) : null;
  const drawn = design?.pages.some((p) => (p.root.children ?? []).length > 0) ?? false;
  const state: ProjectState = run ? (run.status === 'interrupted' ? 'waiting' : 'making') : drawn ? 'ready' : stopped ? 'stopped' : 'empty';
  return { ...meta, state, slides: design?.pages.length ?? 0, cover: drawn ? `/api/projects/${meta.id}/cover?v=${meta.head}` : null };
}

/** What the canvas takes from the carousel's own style sheet, when it has one: the lines parts snap to, and the text sizes. */
async function sheetLines(store: Storage, id: string): Promise<{ margin: number; titleTop: number; sizes?: Record<string, number> } | null> {
  const buf = await store.readSide(id, 'styles');
  if (!buf) return null;
  const Lines = z.object({ margin: z.number(), title: z.object({ top: z.number() }), sizes: z.record(z.number()).optional() });
  try {
    const sheet = Lines.safeParse(JSON.parse(buf.toString('utf8')));
    return sheet.success ? { margin: sheet.data.margin, titleTop: sheet.data.title.top, ...(sheet.data.sizes ? { sizes: sheet.data.sizes } : {}) } : null;
  } catch {
    return null;
  }
}

const LOOK_OPS = new Set<Operation['op']>(['connect', 'setPalette', 'setTheme', 'setToken', 'setFont', 'setBackground']);
/** The style sheet that goes with a new look, so that the agents do not draw on with the old colours. */
async function styleSheetAfter(store: Storage, id: string, before: Design, after: Design, applied: Operation[]): Promise<string | undefined> {
  if (!applied.some((o) => LOOK_OPS.has(o.op))) return undefined;
  const buf = await store.readSide(id, 'styles');
  if (!buf) return undefined;
  try {
    const sheet = StyleSheetSchema.safeParse(JSON.parse(buf.toString('utf8')));
    const next = sheet.success ? sheetAfter(sheet.data, before, after) : null;
    return next ? JSON.stringify(next, null, 2) : undefined;
  } catch {
    return undefined; // a sheet that cannot be read is left alone
  }
}

/** The slides that are numbered steps, for the numbers the canvas puts right when slides move. */
async function stepPages(store: Storage, id: string): Promise<string[]> {
  return Object.entries(await readSlides({ store }, id)).filter(([, s]) => s.slide.job === 'step').map(([pageId]) => pageId);
}

/** The slide that shows best what a version changed: the first one that is new or different, else the cover. */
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

  app.get('/', async (c) => c.json(await Promise.all((await store.listProjects({ bin: c.req.query('bin') === '1' })).map((m) => projectInfo(store, m)))));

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
    const [design, assets, sheet, steps, look] = await Promise.all([store.loadDesign(id), store.listAssets(id), sheetLines(store, id), stepPages(store, id), madeLook(store, id)]);
    // The name it was drawn with: by it the canvas finds the name lines nobody marked yet.
    const signed = { name: look?.name ?? deps.brand.name, handle: look?.handle ?? (look?.name === undefined ? deps.brand.handle : '') };
    return c.json({ meta, design, assets, sheet, steps, signed });
  });

  app.patch('/:id', async (c) => {
    const id = c.req.param('id');
    const { name } = RenameBody.parse(await body(c));
    return c.json(await withProjectLock(store, id, () => store.renameProject(id, name)));
  });

  app.post('/:id/copy', async (c) => {
    const id = c.req.param('id');
    const { name } = CopyBody.parse(await optionalBody(c));
    const meta = await store.getProject(id);
    return c.json(await withProjectLock(store, id, () => store.copyProject(id, name ?? `${meta.name.slice(0, 73)} (copy)`)), 201);
  });

  // Into the bin, for BIN_DAYS. A carousel the agents work on stays.
  app.delete('/:id', async (c) => {
    const id = c.req.param('id');
    await store.getProject(id);
    if ((await activeRun(store, id))?.status === 'running') return c.json({ error: 'busy', message: 'The agents are working on this carousel. Stop them first.' }, 409);
    return c.json(await withProjectLock(store, id, () => store.binProject(id, true)));
  });

  app.post('/:id/unbin', async (c) => {
    const id = c.req.param('id');
    return c.json(await withProjectLock(store, id, () => store.binProject(id, false)));
  });

  // The first slide as a small picture, drawn once per version.
  app.get('/:id/cover', async (c) => {
    const id = c.req.param('id');
    const meta = await store.getProject(id);
    const rt = deps.runtime;
    if (!rt) return c.json({ error: 'not_found' }, 404);
    const drawn = await store.readProjectFile(id, 'thumbs/cover.json');
    let picture = drawn && (JSON.parse(drawn.toString('utf8')) as { version: number }).version === meta.head ? await store.readProjectFile(id, 'thumbs/cover.jpg') : null;
    if (!picture) {
      const design = await store.loadDesign(id);
      picture = await toJpeg(await rt.measurer.screenshot(renderPage(design, design.pages[0]!.id, await serverRenderCtx(rt, id, 'thumbnail'))), 80);
      await store.writeProjectFile(id, 'thumbs/cover.jpg', picture);
      await store.writeProjectFile(id, 'thumbs/cover.json', JSON.stringify({ version: meta.head }));
    }
    return c.body(new Uint8Array(picture), 200, { 'content-type': 'image/jpeg', 'x-content-type-options': 'nosniff', 'cache-control': 'private, max-age=3600' });
  });

  app.post('/:id/ops', async (c) => {
    const id = c.req.param('id');
    await store.getProject(id);
    const batch = OpBatchSchema.parse(await body(c)) as OpBatch;
    const sides = async ({ before, design, applied }: { before: Design; design: Design; applied: Operation[] }) => {
      const [slides, styles] = await Promise.all([slidesAfter({ store }, id, applied), styleSheetAfter(store, id, before, design, applied)]);
      return slides === undefined && styles === undefined ? undefined : { ...(slides === undefined ? {} : { slides }), ...(styles === undefined ? {} : { styles }) };
    };
    return batchResponse(c, await applyBatch(store, id, batch, { ...blockOpts, sides }));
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

  // What a version looked like, on the slide it changed. A version never changes, so its picture is drawn once.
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
      const html = renderPage(design, changedPage(before, design), await serverRenderCtx(rt, id, 'thumbnail'));
      picture = await toJpeg(await rt.measurer.screenshot(html), 78, 320);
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
