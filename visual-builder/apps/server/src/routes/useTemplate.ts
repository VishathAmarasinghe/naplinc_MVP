import type { Runtime } from '@vb/agent';
import { toJpeg } from '@vb/assets';
import { pixelDiff } from '@vb/measure/node';
import type { PostTemplateCard, TemplateSearch } from '@vb/schema';
import { NotFoundError } from '@vb/store';
import { matchWords, studioIcons, templateToDesign, type CatalogEntry, type TemplateIndex, type TemplateShelf } from '@vb/templates';
import { Hono, type Context } from 'hono';
import { z } from 'zod';
import { BadRequest } from '../app.ts';

/** Templates for the user: the gallery with its pictures and search, and a new post from one. No model writes or draws here. */

/** Wide enough for the large picture of the gallery on a sharp screen. */
const PICTURE = { width: 800, quality: 84 } as const;
const StartBody = z.object({ name: z.string().trim().min(1).max(80).optional() }).strict();
const SearchBody = z.object({ text: z.string().trim().min(2).max(200) }).strict();

const json = async (c: Context): Promise<unknown> => { try { return await c.req.json(); } catch { throw new BadRequest('body must be JSON'); } };

/** What the sample page shows that is not true of the user. */
function watchOut(t: CatalogEntry): string[] {
  if (t.layouts[0]!.live) return ['The numbers are samples. Click the chart and put in your own: the drawing follows them. Look at the words around it too, some of them name a number.'];
  return [
    ...(t.filters.contentShapes.includes('data') || t.layouts[0]!.needs === 'data' ? ['The numbers are samples, and the drawing does not move with them. Before you post it, put in your own numbers and make the drawing fit them.'] : []),
    ...(t.filters.needsPhoto ? ['A drawn figure stands where your photo belongs.'] : []),
  ];
}

const card = (t: CatalogEntry): PostTemplateCard => ({
  slug: t.slug, name: t.name, about: t.embed.fits, useCases: t.embed.useCases, styleTags: t.metadata.styleTags, density: t.filters.density, points: t.filters.points,
  watchOut: watchOut(t), picture: `/api/templates/${t.slug}/picture?v=${t.check.hash}`,
});

export function templateUseRoutes(rt: Runtime, shelf: TemplateShelf, index?: Pick<TemplateIndex, 'rank'>): Hono {
  const app = new Hono();
  const icons = studioIcons(rt.icons);
  const drawing = {
    brand: rt.brand, diff: pixelDiff, iconSearch: icons.search, assetIds: new Set<string>(), screenshot: (html: string) => rt.measurer.screenshot(html),
    ctx: { brand: rt.brand, icon: (n: string) => icons.get(n), assetUrl: (id: string) => id, assets: {}, filesBaseUrl: 'http://vb.local/files', mode: 'export' as const },
  };
  /** By template; holds until its files change. */
  const pictures = new Map<string, { hash: string; picture: Promise<Buffer | null> }>();

  app.get('/gallery', async (c) => c.json((await shelf.list()).map(card)));

  app.post('/gallery/search', async (c) => {
    const { text } = SearchBody.parse(await json(c));
    const list = await shelf.list();
    const ids = await index?.rank(text).catch((e: unknown) => { console.warn(`[templates] search by words only: ${(e as Error).message}`); return []; }) ?? [];
    const found = ids.flatMap((id) => list.find((t) => t.id === id) ?? []);
    const result: TemplateSearch = found.length ? { ranked: true, slugs: found.map((t) => t.slug) } : { ranked: false, slugs: matchWords(text, list).map((t) => t.slug) };
    return c.json(result);
  });

  app.get('/:slug/picture', async (c) => {
    const slug = c.req.param('slug');
    const entry = (await shelf.list()).find((t) => t.slug === slug);
    if (!entry) throw new NotFoundError(`there is no template "${slug}"`);
    let known = pictures.get(slug);
    if (known?.hash !== entry.check.hash) {
      known = { hash: entry.check.hash, picture: shelf.preview(slug, entry.layouts[0]!.id).then((png) => (png ? toJpeg(png, PICTURE.quality, PICTURE.width) : null)).catch(() => null) };
      pictures.set(slug, known);
    }
    const picture = await known.picture;
    if (!picture) { pictures.delete(slug); throw new NotFoundError('there is no picture of this template'); }
    return c.body(new Uint8Array(picture), 200, { 'content-type': 'image/jpeg', 'x-content-type-options': 'nosniff', 'cache-control': 'private, max-age=86400' });
  });

  app.post('/:slug/start', async (c) => {
    const slug = c.req.param('slug');
    const { name } = StartBody.parse(await json(c));
    const template = await shelf.load(slug);
    if (!template) throw new NotFoundError(`there is no template "${slug}"`);
    const { design } = await templateToDesign(template, { ...drawing, author: { name: rt.brand.name, handle: rt.brand.handle } });
    return c.json(await rt.store.createProject({ name: name ?? template.info.name, design }), 201);
  });

  return app;
}
