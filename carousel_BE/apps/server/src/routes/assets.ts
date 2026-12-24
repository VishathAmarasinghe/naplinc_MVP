import { Hono } from 'hono';
import { processUpload, UPLOAD_MESSAGES, UploadError } from '@vb/assets';
import { UPLOAD_MAX_BYTES } from '@vb/schema';
import type { AppDeps } from '../app.ts';
import { BadRequest } from '../app.ts';
import { atMost } from '../guard.ts';

const STATUS = { too_large: 413, unsupported: 415, corrupt: 422 } as const;

/** POST /api/projects/:id/assets (multipart field `file`): checks, normalises and stores an uploaded image. */
export function assetRoutes({ store }: AppDeps): Hono {
  const r = new Hono();
  r.post('/:id/assets', atMost(UPLOAD_MAX_BYTES, UPLOAD_MESSAGES.too_large), async (c) => {
    const id = c.req.param('id');
    await store.getProject(id);
    const body = await c.req.parseBody();
    const file = body['file'];
    if (!(file instanceof File)) throw new BadRequest('Missing file field "file"');
    if (file.size > UPLOAD_MAX_BYTES) return c.json({ error: 'too_large', message: UPLOAD_MESSAGES.too_large }, 413);
    try {
      const up = await processUpload(Buffer.from(await file.arrayBuffer()));
      const asset = await store.saveAsset(id, { original: up.original, preview: up.preview, ext: up.ext }, { mime: up.mime, width: up.width, height: up.height, brightness: up.brightness });
      return c.json(asset, 201);
    } catch (e) {
      if (e instanceof UploadError) return c.json({ error: e.code, message: e.message }, STATUS[e.code]);
      throw e;
    }
  });
  return r;
}
