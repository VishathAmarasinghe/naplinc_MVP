import { TEMPLATE_CONTENT_SHAPES } from '@vb/schema';
import { z } from 'zod';
import { readCatalog, type CatalogEntry } from './build.ts';
import type { Embedder } from './embed.ts';
import { ASPECT_NAMES, type VectorStore, type Vectors } from './qdrant.ts';
import { isLive, slidePointId } from './sync.ts';

const Text = z.string().trim().min(3).max(500);

/** What the agent looks for, in plain words, by the same four sides a template is described by. */
export const FindTemplatesSchema = z.object({
  fits: Text.describe('The shape of the content and what it does for the reader, e.g. "Five actions in order, each with a short explanation". No topic.'),
  style: Text.describe('What it should look like: style words, type, shapes, drawings or photos.'),
  useCases: Text.describe('The kind of post and field, e.g. "career advice for new managers".'),
  feel: Text.describe('Mood, voice and reader.'),
  needs: z.object({
    contentShape: z.enum(TEMPLATE_CONTENT_SHAPES).optional(),
    slides: z.number().int().min(2).max(20).optional(),
    hasPhoto: z.boolean().optional(),
  }).strict().default({}),
  colors: z.object({ useBrand: z.boolean(), family: z.array(z.string()).default([]) }).strict().default({ useBrand: false, family: [] }),
}).strict();
export type FindTemplates = z.input<typeof FindTemplatesSchema>;

export type FoundTemplate = { score: number | null; template: CatalogEntry };
/** `ranked` is false when the index could not be asked: then every template that can work is returned, in no order. */
export type FindResult = { ranked: boolean; found: FoundTemplate[]; problem?: string };

/** Far more than one family has, so that dropping its other members still leaves enough. */
const CANDIDATES = 50;

export async function findTemplates(query: FindTemplates, deps: { catalog: string; store: VectorStore; embedder: Embedder; limit?: number }): Promise<FindResult> {
  const q = FindTemplatesSchema.parse(query);
  const live = ((await readCatalog(deps.catalog))?.templates ?? []).filter(isLive);
  try {
    const v = await deps.embedder.embed(ASPECT_NAMES.map((a) => q[a]));
    const hits = await deps.store.search(Object.fromEntries(ASPECT_NAMES.map((a, i) => [a, v[i]!])) as Vectors, {
      kind: 'template', ...q.needs, mustRecolor: q.colors.useBrand, colorFamily: q.colors.useBrand ? [] : q.colors.family.map((c) => c.toLowerCase()),
    }, CANDIDATES);
    const families = new Set<string>();
    return { ranked: true, found: hits.flatMap((h) => {
      const template = live.find((t) => t.id === h.id);
      const family = template?.family ?? template?.id;
      if (!template || !family || families.has(family)) return [];
      families.add(family);
      return [{ score: h.score, template }];
    }).slice(0, deps.limit ?? 3) };
  } catch (e) {
    const { contentShape, slides, hasPhoto } = q.needs;
    const fit = live.filter((t) => (!contentShape || t.filters.contentShapes.includes(contentShape))
      && (!slides || (t.filters.slides.min <= slides && t.filters.slides.max >= slides))
      && !(hasPhoto === false && t.filters.needsPhoto) && !(q.colors.useBrand && !t.metadata.canRecolor));
    return { ranked: false, found: fit.map((template) => ({ score: null, template })), problem: (e as Error).message };
  }
}

export type CatalogSlide = CatalogEntry['slides'][number];
export type FoundSlide = { score: number; template: CatalogEntry; slide: CatalogSlide };

/**
 * Single slides by what they do for the reader ("a slide that compares two numbers"), from any template: to borrow from,
 * also when no whole template fits. At most one from each family. Throws when the index cannot be asked.
 */
export async function findSlides(what: string, deps: { catalog: string; store: VectorStore; embedder: Embedder; limit?: number }): Promise<FoundSlide[]> {
  const live = ((await readCatalog(deps.catalog))?.templates ?? []).filter(isLive);
  const byPoint = new Map(live.flatMap((template) => template.slides.map((slide) => [slidePointId(template.id, slide.id), { template, slide }] as const)));
  const [fits] = await deps.embedder.embed([what]);
  const hits = await deps.store.search({ fits: fits! }, { kind: 'slide' }, CANDIDATES);
  const families = new Set<string>();
  return hits.flatMap((h) => {
    const at = byPoint.get(h.id);
    const family = at?.template.family ?? at?.template.id;
    if (!at || !family || families.has(family)) return [];
    families.add(family);
    return [{ score: h.score, ...at }];
  }).slice(0, deps.limit ?? 3);
}
