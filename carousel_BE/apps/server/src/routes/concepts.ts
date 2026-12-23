import { Hono } from 'hono';
import { designHash } from '@vb/agent';
import type { Design } from '@vb/schema';
import { assertProjectId, PathError, type Storage } from '@vb/store';

const CONCEPT_ID = /^c\d{1,3}$/;

async function readJson(store: Storage, id: string, rel: string): Promise<unknown> {
  const buf = await store.readProjectFile(id, rel);
  return buf ? (JSON.parse(buf.toString('utf8')) as unknown) : null;
}

/** GET /:id/concepts/:cid → { concept, design, designHash, checks } for the concept preview; "Use this" sends the hash back. */
export function conceptRoutes(store: Storage): Hono {
  return new Hono().get('/:id/concepts/:cid', async (c) => {
    const id = c.req.param('id');
    const cid = c.req.param('cid');
    assertProjectId(id);
    if (!CONCEPT_ID.test(cid)) throw new PathError(`invalid concept id "${cid}"`);
    const concept = await readJson(store, id, `concepts/${cid}/concept.json`);
    if (!concept) return c.json({ error: 'not_found' }, 404);
    const design = (await readJson(store, id, `concepts/${cid}/design.json`)) as Design | null;
    return c.json({ concept, design, designHash: design ? designHash(design) : null, checks: await readJson(store, id, `concepts/${cid}/checks.json`) });
  });
}
