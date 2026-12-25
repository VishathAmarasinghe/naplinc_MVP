import { serverRenderCtx, type Runtime } from '@vb/agent';
import { toJpeg } from '@vb/assets';
import { renderPage } from '@vb/renderer';
import type { RecentWork } from '@vb/schema';
import { assertProjectId } from '@vb/store';
import { Hono } from 'hono';

const PICTURE = { width: 480, quality: 82 } as const;
const KEPT = 400;

/** The start page's recent works: every project by its last change, and a picture of its first page. No model. */
export function recentRoutes(rt: Runtime): Hono {
  const app = new Hono();
  /** By project; holds until another version is the current one. */
  const pictures = new Map<string, { version: number; picture: Promise<Buffer | null> }>();

  async function draw(id: string): Promise<Buffer | null> {
    const design = await rt.store.loadDesign(id);
    const page = design.pages[0]!;
    if (!page.root.children?.length) return null;
    return toJpeg(await rt.measurer.screenshot(renderPage(design, page.id, await serverRenderCtx(rt, id, 'export'))), PICTURE.quality, PICTURE.width);
  }

  /** With `?bin=1`: only what is in the bin. */
  app.get('/recent', async (c) => c.json((await rt.store.listRecent({ bin: c.req.query('bin') === '1' })).map(({ meta, changedAt }): RecentWork => ({
    id: meta.id, name: meta.name, changedAt, picture: `/api/projects/${meta.id}/picture?v=${meta.head}`, ...(meta.deletedAt ? { deletedAt: meta.deletedAt } : {}),
  }))));

  /** 204 for a post with nothing on it yet. */
  app.get('/:id/picture', async (c) => {
    const id = c.req.param('id');
    assertProjectId(id);
    const { head } = await rt.store.getProject(id);
    let known = pictures.get(id);
    if (known?.version !== head) {
      known = { version: head, picture: draw(id) };
      pictures.delete(id);
      pictures.set(id, known);
      if (pictures.size > KEPT) pictures.delete(pictures.keys().next().value!);
      known.picture.catch(() => { pictures.delete(id); });
    }
    const picture = await known.picture;
    if (!picture) return c.body(null, 204, { 'cache-control': 'no-store' });
    return c.body(new Uint8Array(picture), 200, { 'content-type': 'image/jpeg', 'x-content-type-options': 'nosniff', 'cache-control': 'private, max-age=86400' });
  });
  return app;
}
