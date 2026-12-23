import { Hono } from 'hono';
import { FILE_MESSAGES, FileError, saveUpload } from '@vb/agent';
import { FILE_MAX_BYTES } from '@vb/schema';
import type { AppDeps } from '../app.ts';
import { BadRequest } from '../app.ts';

const STATUS = { too_large: 413, unsupported: 415, corrupt: 422, no_text: 422, locked: 422, too_many_pages: 422 } as const;

/** POST /api/projects/:id/sources (multipart field `file`): reads and stores a PDF, text or Markdown document for the next carousel. */
export function sourceRoutes({ store }: Pick<AppDeps, 'store'>): Hono {
  return new Hono().post('/:id/sources', async (c) => {
    const id = c.req.param('id');
    await store.getProject(id);
    const file = (await c.req.parseBody())['file'];
    if (!(file instanceof File)) throw new BadRequest('Missing file field "file"');
    if (file.size > FILE_MAX_BYTES) return c.json({ error: 'too_large', message: FILE_MESSAGES.too_large }, 413);
    try {
      return c.json(await saveUpload(store, id, file.name, Buffer.from(await file.arrayBuffer())), 201);
    } catch (e) {
      if (e instanceof FileError) return c.json({ error: e.reason, message: e.message }, STATUS[e.reason]);
      throw e;
    }
  });
}
