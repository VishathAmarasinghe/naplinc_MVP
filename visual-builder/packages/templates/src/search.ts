import { TEMPLATE_CONTENT_SHAPES, TEMPLATE_DENSITIES } from '@vb/schema';
import { z } from 'zod';
import { readCatalog, type CatalogEntry } from './build.ts';
import type { Embedder } from './embed.ts';
import { ASPECT_NAMES, type VectorStore, type Vectors } from './qdrant.ts';
import { isLive } from './sync.ts';

const Text = z.string().trim().min(3).max(500);

/** What the agent looks for, in plain words, by the same four sides a template is described by. */
export const FindTemplatesSchema = z.object({
  fits: Text.describe('The shape of the content and what it does for the reader, e.g. "Five actions in order, each with a short explanation". No topic.'),
  style: Text.describe('What it should look like: style words, type, shapes, drawings or photos.'),
  useCases: Text.describe('The kind of post and field, e.g. "career advice for new managers".'),
  feel: Text.describe('Mood, voice and reader.'),
  needs: z.object({
    contentShape: z.enum(TEMPLATE_CONTENT_SHAPES).optional(),
    points: z.number().int().min(1).max(40).optional().describe('How many points the content has'),
    density: z.enum(TEMPLATE_DENSITIES).optional(),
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
      ...q.needs, mustRecolor: q.colors.useBrand, colorFamily: q.colors.useBrand ? [] : q.colors.family.map((c) => c.toLowerCase()),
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
    const { contentShape, points, density, hasPhoto } = q.needs;
    const fit = live.filter((t) => (!contentShape || t.filters.contentShapes.includes(contentShape))
      && (!points || (t.filters.points.min <= points && t.filters.points.max >= points)) && (!density || t.filters.density === density)
      && !(hasPhoto === false && t.filters.needsPhoto) && !(q.colors.useBrand && !t.metadata.canRecolor));
    return { ranked: false, found: fit.map((template) => ({ score: null, template })), problem: (e as Error).message };
  }
}

const ASKED_MAX = 200;

/**
 * Every template in the index for one text of a user, best first: the text is compared with all four descriptions, since it
 * may name a look, a use or a mood. `asked` keeps the embeddings, so the same words are paid for once.
 */
export async function rankTemplates(text: string, deps: { store: VectorStore; embedder: Embedder; asked: Map<string, number[]> }): Promise<string[]> {
  const key = text.trim().toLowerCase();
  let vector = deps.asked.get(key);
  if (!vector) {
    vector = (await deps.embedder.embed([key]))[0]!;
    if (deps.asked.size >= ASKED_MAX) deps.asked.delete(deps.asked.keys().next().value!);
    deps.asked.set(key, vector);
  }
  return (await deps.store.search(Object.fromEntries(ASPECT_NAMES.map((a) => [a, vector])) as Vectors, {}, 500)).map((h) => h.id);
}

/** Without the index: the templates that hold the most of the words, best first; one that holds none is left out. */
export function matchWords(text: string, list: CatalogEntry[]): CatalogEntry[] {
  const words = [...new Set(text.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? [])];
  return list.map((t) => {
    const hay = [t.name, ...Object.values(t.embed), ...t.metadata.styleTags, ...t.metadata.useCaseTags, ...t.metadata.colorFamily, ...t.filters.contentShapes].join(' ').toLowerCase();
    return { t, hits: words.filter((w) => hay.includes(w)).length };
  }).filter((x) => x.hits).sort((a, b) => b.hits - a.hits).map((x) => x.t);
}
