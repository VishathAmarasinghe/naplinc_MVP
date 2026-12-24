import { Hono } from 'hono';
import { BRAND_FILE } from '@vb/schema';
import { PathError } from '@vb/store';
import type { AppDeps } from '../app.ts';

const ALLOWED = [/^fonts\//, /^icons\//, /^projects\/[a-z0-9-]{1,64}\/(assets|exports|concepts)\//, new RegExp(`^brand/${BRAND_FILE.source.slice(1)}`)];

const TYPES: Record<string, string> = {
  woff2: 'font/woff2', woff: 'font/woff', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  webp: 'image/webp', pdf: 'application/pdf', zip: 'application/zip', txt: 'text/plain; charset=utf-8', json: 'application/json',
};

/** Static workspace files, limited to fonts, icons, the pictures of the user's brand and project assets, exports and concepts. */
export function fileRoutes(deps: AppDeps): Hono {
  return new Hono().get('/*', async (c) => {
    const raw = c.req.path.replace(/^\/files\/?/, '');
    let segments: string[];
    try {
      segments = raw.split('/').map((s) => decodeURIComponent(s));
    } catch {
      throw new PathError('bad encoding');
    }
    if (segments.some((s) => s === '' || s === '.' || s === '..' || /[\\/\0]/.test(s))) throw new PathError(`invalid path "${raw}"`);
    const rel = segments.join('/');
    if (!ALLOWED.some((re) => re.test(rel))) return c.json({ error: 'forbidden' }, 403);
    const buf = await deps.store.readWorkspaceFile(rel);
    if (!buf) return c.json({ error: 'not_found' }, 404);
    const ext = rel.split('.').pop()!.toLowerCase();
    return c.body(new Uint8Array(buf), 200, {
      'content-type': TYPES[ext] ?? 'application/octet-stream',
      'x-content-type-options': 'nosniff',
      'cache-control': 'no-cache',
    });
  });
}
