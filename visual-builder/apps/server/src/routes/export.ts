import { Hono } from 'hono';
import { z } from 'zod';
import { acceptClaim, currentClaims, exportDesign, type Runtime } from '@vb/agent';
import { assertProjectId, NotFoundError } from '@vb/store';

const AcceptBody = z.object({ partId: z.string().min(1).max(80), accept: z.boolean() }).strict();
const ExportBody = z.object({ format: z.literal('png') }).strict();

/**
 * POST /:id/claims checks the words of the saved design and returns the report; POST /:id/claims/accept accepts one
 * text as it is; POST /:id/export writes one PNG per page, or answers 409 claims_open with the report while a text is
 * overstated or unsupported.
 */
export function exportRoutes(rt: Runtime): Hono {
  const projectOf = async (id: string) => { assertProjectId(id); await rt.store.getProject(id); return id; };
  return new Hono()
    .post('/:id/claims', async (c) => c.json((await currentClaims(rt, await projectOf(c.req.param('id')))).report))
    .post('/:id/claims/accept', async (c) => {
      const id = await projectOf(c.req.param('id'));
      const { partId, accept } = AcceptBody.parse(await c.req.json());
      const report = await acceptClaim(rt, id, partId, accept);
      if (!report) throw new NotFoundError(`text ${partId} is not in the claim report`);
      return c.json(report);
    })
    .post('/:id/export', async (c) => {
      const id = await projectOf(c.req.param('id'));
      ExportBody.parse(await c.req.json());
      const r = await exportDesign(rt, id);
      return r.ok ? c.json({ version: r.version, files: r.files }) : c.json({ error: 'claims_open', report: r.report }, 409);
    });
}
