import { paragraphsOf, PASTE_MAX, planTemplate, SERVER_FILES_BASE, startDesign, startProject, type Runtime } from '@vb/agent';
import { toJpeg } from '@vb/assets';
import { MAX_PAGES, SlideChoicesSchema, TEMPLATE_TAKES, type GalleryTemplate } from '@vb/schema';
import { assertProjectId, NotFoundError } from '@vb/store';
import { galleryTemplate, type CatalogEntry, type TemplateShelf } from '@vb/templates';
import { Hono, type Context } from 'hono';
import { z } from 'zod';
import { BadRequest } from '../app.ts';
import { atMost } from '../guard.ts';

/** Templates for the user: the gallery with its pictures, a new carousel from one, and one on a carousel that exists. No model, no search index. */

/** Wide enough for the large picture of the gallery on a sharp screen. */
const PICTURE = { width: 640, quality: 82 } as const;
const Name = z.string().trim().min(1).max(80);
const Text = z.string().trim().min(1, 'there are no words').max(PASTE_MAX, `at most ${PASTE_MAX} characters`)
  .refine((t) => paragraphsOf(t).length <= MAX_PAGES, `at most ${MAX_PAGES} slides: join some of the paragraphs`).refine((t) => paragraphsOf(t).length > 0, 'there are no words');
const DraftBody = z.object({ text: Text, choices: SlideChoicesSchema.optional() }).strict();
const StartBody = z.object({ name: Name.optional(), text: Text.optional(), choices: SlideChoicesSchema.optional() }).strict();
const PlanBody = z.object({
  template: z.string().max(80), take: z.enum(TEMPLATE_TAKES), pageId: z.string().max(80).optional(), choices: SlideChoicesSchema.optional(),
  /** The version the user sees: a plan for another one would not fit it. */
  version: z.number().int().min(1),
}).strict();

const json = async (c: Context): Promise<unknown> => { try { return await c.req.json(); } catch { throw new BadRequest('body must be JSON'); } };

export function templateUseRoutes(rt: Runtime, shelf: TemplateShelf): Hono {
  const app = new Hono();
  const small = atMost(256 * 1024, 'This is too much text');
  const drawing = { brand: rt.brand, ctx: { brand: rt.brand, icon: () => undefined, assetUrl: (id: string) => id, assets: {}, filesBaseUrl: SERVER_FILES_BASE, mode: 'export' as const } };

  /** What was worked out for a template holds until its files change. */
  const cards = new Map<string, { hash: string; card: Promise<GalleryTemplate | null> }>();
  const pictures = new Map<string, { hash: string; picture: Promise<Buffer | null> }>();
  const cardOf = (entry: CatalogEntry): Promise<GalleryTemplate | null> => {
    const known = cards.get(entry.slug);
    if (known?.hash === entry.check.hash) return known.card;
    const card = shelf.load(entry.slug).then((t) => (t ? galleryTemplate(t, entry.check.hash.slice(0, 12), drawing) : null))
      // One template that cannot be read must not close the gallery; the next request tries again.
      .catch((e: unknown) => { console.error(`[templates] ${entry.slug}:`, e); cards.delete(entry.slug); return null; });
    cards.set(entry.slug, { hash: entry.check.hash, card });
    return card;
  };
  const entryOf = async (slug: string): Promise<CatalogEntry> => {
    const entry = (await shelf.list()).find((t) => t.slug === slug);
    if (!entry) throw new NotFoundError(`there is no template "${slug}"`);
    return entry;
  };
  const templateOf = async (slug: string) => {
    const entry = await entryOf(slug);
    const [template, card] = await Promise.all([shelf.load(slug), cardOf(entry)]);
    if (!template || !card) throw new NotFoundError(`the template "${slug}" cannot be read`);
    return { template, card };
  };

  app.get('/templates/gallery', async (c) => c.json((await Promise.all((await shelf.list()).map(cardOf))).filter((x) => x !== null)));

  app.get('/templates/:slug/slides/:slideId/picture', async (c) => {
    const [slug, slideId] = [c.req.param('slug'), c.req.param('slideId')];
    const entry = await entryOf(slug);
    if (!entry.slides.some((s) => s.id === slideId)) throw new NotFoundError(`"${slug}" has no slide "${slideId}"`);
    const key = `${slug}/${slideId}`;
    let known = pictures.get(key);
    if (known?.hash !== entry.check.hash) {
      known = { hash: entry.check.hash, picture: shelf.preview(slug, slideId).then((png) => (png ? toJpeg(png, PICTURE.quality, PICTURE.width) : null)).catch(() => { pictures.delete(key); return null; }) };
      pictures.set(key, known);
    }
    const picture = await known.picture;
    if (!picture) throw new NotFoundError('there is no picture of this slide');
    return c.body(new Uint8Array(picture), 200, { 'content-type': 'image/jpeg', 'x-content-type-options': 'nosniff', 'cache-control': 'private, max-age=86400' });
  });

  /** Pasted words in this template, to look at before the carousel is made. */
  app.post('/templates/:slug/draft', small, async (c) => {
    const { text, choices } = DraftBody.parse(await json(c));
    const { template } = await templateOf(c.req.param('slug'));
    const { design, slides } = await startDesign(rt, template, { text, ...(choices ? { choices } : {}) });
    return c.json({ design, slides });
  });

  app.post('/templates/:slug/start', small, async (c) => {
    const { name, text, choices } = StartBody.parse(await json(c));
    const { template } = await templateOf(c.req.param('slug'));
    const title = text ? paragraphsOf(text)[0]!.split('\n')[0]!.slice(0, 80).trim() : template.info.name;
    return c.json(await startProject(rt, template, name ?? title, { ...(text ? { text } : {}), ...(choices ? { choices } : {}) }), 201);
  });

  /** What the template would change on this carousel. Nothing is saved: the canvas shows it and sends the operations. */
  app.post('/projects/:id/template', small, async (c) => {
    const id = c.req.param('id');
    assertProjectId(id);
    const input = PlanBody.parse(await json(c));
    const design = await rt.store.loadDesign(id);
    if (design.version !== input.version) return c.json({ error: 'stale', message: 'The carousel has changed meanwhile', version: design.version }, 409);
    if (input.pageId && !design.pages.some((p) => p.id === input.pageId)) throw new NotFoundError('that slide is not there any more');
    const { template, card } = await templateOf(input.template);
    const entries = await shelf.list();
    return c.json(await planTemplate(rt, id, design, {
      template, look: card.look, take: input.take, ...(input.pageId ? { scope: { pageId: input.pageId } } : {}), ...(input.choices ? { choices: input.choices } : {}),
      dataLayout: async (slug, slideId) => entries.find((t) => t.slug === slug)?.slides.find((s) => s.id === slideId)?.needs === 'data',
    }));
  });

  return app;
}
