import { Hono } from 'hono';
import { z } from 'zod';
import { layoutCheck, readingCheck, type Runtime } from '@vb/agent';
import { assertProjectId } from '@vb/store';

const Body = z.object({ pages: z.array(z.string()).optional() }).strict();

/** POST /:id/check — layout checks only (spec 06 replaces this with the full report); writes checks/latest.json. */
export function checkRoutes(rt: Runtime): Hono {
  const app = new Hono();
  // Which words are hard to read on what is drawn behind them, by the pixels. Asked after every change of the look.
  app.post('/:id/reading', async (c) => {
    const id = c.req.param('id');
    assertProjectId(id);
    const { pages } = Body.parse(await c.req.json().catch(() => ({})) ?? {});
    const design = await rt.store.loadDesign(id);
    return c.json({ version: design.version, texts: await readingCheck(rt, id, design, pages) });
  });
  return app.post('/:id/check', async (c) => {
    const id = c.req.param('id');
    assertProjectId(id);
    const raw = await c.req.json().catch(() => ({}));
    const { pages } = Body.parse(raw ?? {});
    const design = await rt.store.loadDesign(id);
    const result = { pages: await layoutCheck(rt, id, design, pages) };
    await rt.store.writeProjectFile(id, 'checks/latest.json', JSON.stringify({ version: design.version, at: new Date().toISOString(), ...result }, null, 2));
    return c.json(result);
  });
}
