import { Hono } from 'hono';
import { z } from 'zod';
import { layoutCheck, type Runtime } from '@vb/agent';
import { assertProjectId } from '@vb/store';

const Body = z.object({ pages: z.array(z.string()).optional() }).strict();

/** POST /:id/check — layout checks only (spec 06 replaces this with the full report); writes checks/latest.json. */
export function checkRoutes(rt: Runtime): Hono {
  return new Hono().post('/:id/check', async (c) => {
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
