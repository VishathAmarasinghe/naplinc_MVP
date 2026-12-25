import type { GalleryTemplate } from '@vb/schema';
import { galleryTemplate, type CatalogEntry, type Template, type TemplateShelf } from '@vb/templates';
import { SERVER_FILES_BASE } from '../renderCtx.ts';
import type { Runtime } from '../runtime.ts';

/** What was worked out for a template holds until its files change. The gallery and the chat use the same. */
const known = new WeakMap<TemplateShelf, Map<string, { hash: string; card: Promise<GalleryTemplate | null> }>>();

export function cardOf(rt: Pick<Runtime, 'brand'>, shelf: TemplateShelf, entry: CatalogEntry): Promise<GalleryTemplate | null> {
  const cards = known.get(shelf) ?? new Map<string, { hash: string; card: Promise<GalleryTemplate | null> }>();
  known.set(shelf, cards);
  const had = cards.get(entry.slug);
  if (had?.hash === entry.check.hash) return had.card;
  const drawing = { brand: rt.brand, ctx: { brand: rt.brand, icon: () => undefined, assetUrl: (id: string) => id, assets: {}, filesBaseUrl: SERVER_FILES_BASE, mode: 'export' as const } };
  const card = shelf.load(entry.slug).then((t) => (t ? galleryTemplate(t, entry.check.hash.slice(0, 12), drawing) : null))
    // One template that cannot be read must not close the gallery; the next request tries again.
    .catch((e: unknown) => { console.error(`[templates] ${entry.slug}:`, e); cards.delete(entry.slug); return null; });
  cards.set(entry.slug, { hash: entry.check.hash, card });
  return card;
}

/** A template with its look, ready for a plan; null when it cannot be read. */
export async function templateNamed(rt: Pick<Runtime, 'brand'>, shelf: TemplateShelf, entry: CatalogEntry): Promise<{ template: Template; look: GalleryTemplate['look'] } | null> {
  const [template, card] = await Promise.all([shelf.load(entry.slug), cardOf(rt, shelf, entry)]);
  return template && card ? { template, look: card.look } : null;
}
