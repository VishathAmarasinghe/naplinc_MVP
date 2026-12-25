import { FindTemplatesSchema, readCatalog, type TemplateIndex } from '@vb/templates';
import { Hono } from 'hono';

/** The search index of the templates, for the agents and for whoever makes templates. */
export function templateIndexRoutes(index: TemplateIndex): Hono {
  const app = new Hono();
  /** Every template with its status and problems, and how the last sync went. */
  app.get('/', async (c) => {
    const catalog = await readCatalog(index.settings.catalog);
    return c.json({ collection: index.settings.collection, embeddingModel: index.settings.embeddingModel, lastSync: index.last(), templates: catalog?.templates ?? [], broken: catalog?.broken ?? [] });
  });
  app.post('/sync', async (c) => { const r = await index.sync(); return c.json(r, r.ok ? 200 : 502); });
  app.post('/search', async (c) => {
    const query = FindTemplatesSchema.parse(await c.req.json().catch(() => null));
    const r = await index.find(query);
    return c.json({ ...r, found: r.found.map(({ score, template: t }) => ({ score, id: t.id, slug: t.slug, name: t.name, preview: t.preview })) });
  });
  return app;
}
