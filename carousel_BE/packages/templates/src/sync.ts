import { createHash } from 'node:crypto';
import { dirname } from 'node:path';
import type { TemplateIndexState } from '@vb/schema';
import { hash, type Catalog, type CatalogEntry } from './build.ts';
import type { Embedder } from './embed.ts';
import { editInfo, writeJson } from './load.ts';
import { ASPECT_NAMES, type Payload, type Point, type VectorStore, type Vectors } from './qdrant.ts';

export type SyncAction = { kind: 'add' | 'replace' | 'update' | 'delete' | 'same'; id: string; slug: string; why: string };

/** In the index: published (or to be indexed again) and without problems. */
export const isLive = (t: CatalogEntry) => (t.status === 'ready_to_publish' || t.status === 'reindex') && t.check.ok;

type CatalogSlide = CatalogEntry['slides'][number];

/** The id of a slide's own entry: always the same for the same template and slide, so it is replaced and never doubled. */
export function slidePointId(templateId: string, slideId: string): string {
  const h = createHash('sha256').update(`${templateId}/${slideId}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

const KIND_WORDS = { start: 'The cover of a carousel', middle: 'A slide inside a carousel', end: 'The last slide of a carousel' } as const;
/** What a slide is searched by: what it is for, and the texts it has room for. Made from info.json, so there is nothing more to write. */
export const slideText = (s: Pick<CatalogSlide, 'kind' | 'use' | 'slots'>): string =>
  `${KIND_WORDS[s.kind]}. ${s.use}. It has places for: ${Object.entries(s.slots).filter(([, x]) => !x.author).map(([name]) => name.toLowerCase()).join(', ')}.`;

export function payloadOf(t: CatalogEntry, model: string): Payload {
  const texts = Object.fromEntries(ASPECT_NAMES.map((a) => [a, t.embed[a]])) as Payload['texts'];
  const fields = {
    kind: 'template' as const, slug: t.slug, name: t.name, version: t.version, contentShapes: t.filters.contentShapes, slidesMin: t.filters.slides.min, slidesMax: t.filters.slides.max,
    needsPhoto: t.filters.needsPhoto, needsIllustration: t.filters.needsIllustration, canRecolor: t.metadata.canRecolor,
    styleTags: t.metadata.styleTags, useCaseTags: t.metadata.useCaseTags, colorFamily: t.metadata.colorFamily, texts,
  };
  return { ...fields, embedHash: hash([model, texts, t.slides.map((s) => [s.id, slideText(s)])]), fieldsHash: hash(fields) };
}

/** The entry of one slide: found by what it is for, with its template's filters. */
function slidePayload(t: CatalogEntry, s: CatalogSlide, own: Payload): Payload {
  return { ...own, kind: 'slide', template: t.id, slide: s.id, name: `${t.name}, ${s.id}`, texts: { fits: slideText(s) } };
}

/** What makes the index match the catalog. Comparing both, not reacting to edits, also repairs what an earlier run missed. */
export function planSync(catalog: Catalog, stored: Map<string, Payload>, model: string): SyncAction[] {
  const out: SyncAction[] = [];
  const known = new Map(catalog.templates.map((t) => [t.id, t]));
  for (const t of catalog.templates.filter(isLive)) {
    const old = stored.get(t.id);
    const now = payloadOf(t, model);
    const [kind, why]: [SyncAction['kind'], string] = !old ? ['add', 'new in the index']
      : t.slides.some((s) => !stored.has(slidePointId(t.id, s.id))) ? ['replace', 'not every slide has its entry']
        : t.status === 'reindex' ? ['replace', 'reindex asked for']
        : old.embedHash !== now.embedHash ? ['replace', 'search texts or embedding model changed']
          : old.fieldsHash !== now.fieldsHash ? ['update', 'other fields changed'] : ['same', 'unchanged'];
    out.push({ kind, id: t.id, slug: t.slug, why });
  }
  for (const [id, p] of stored) {
    // The slides come and go with their template (strayPoints).
    if (p.kind === 'slide') continue;
    const t = known.get(id);
    if (t && isLive(t)) continue;
    out.push({ kind: 'delete', id, slug: t?.slug ?? p.slug, why: !t ? 'folder gone or unreadable' : t.check.ok ? `status is ${t.status}` : 'it fails its checks' });
  }
  return out;
}

/** Entries of slides whose template is not in the index any more, or that the template no longer has. */
function strayPoints(catalog: Catalog, stored: Map<string, Payload>): string[] {
  const wanted = new Set(catalog.templates.filter(isLive).flatMap((t) => t.slides.map((s) => slidePointId(t.id, s.id))));
  return [...stored].filter(([id, p]) => p.kind === 'slide' && !wanted.has(id)).map(([id]) => id);
}

export type SyncResult = { actions: SyncAction[]; errors: string[] };

/**
 * Bring the index in line with the catalog, then write the outcome into each info.json (and a finished `reindex` back to
 * `ready_to_publish`). When embedding fails, those templates keep their old entries and are reported; everything else goes on.
 */
export async function syncIndex(args: { file: string; catalog: Catalog; store: VectorStore; embedder: Embedder; dryRun?: boolean; now?: () => Date }): Promise<SyncResult> {
  const { file, catalog, store, embedder } = args;
  // Nothing at all is far more likely a wrong path than a wish to empty the index.
  if (!catalog.templates.length) throw new Error(`no readable template beside ${file}; the index was left as it is`);
  const root = dirname(file);
  const stored = await store.list();
  const actions = planSync(catalog, stored, embedder.model);
  if (args.dryRun) return { actions, errors: [] };

  const errors: string[] = [];
  const failed = new Set<string>();
  await store.remove([...actions.filter((a) => a.kind === 'delete').map((a) => a.id), ...strayPoints(catalog, stored)]);
  const byId = new Map(catalog.templates.map((t) => [t.id, t]));
  const fresh: Point[][] = [];
  // Every embedding first, in one request: after a change of model the collection is made anew with the first one saved.
  const wanted = actions.filter((a) => a.kind === 'add' || a.kind === 'replace');
  try {
    const texts = wanted.flatMap((a) => { const t = byId.get(a.id)!; return [...ASPECT_NAMES.map((x) => t.embed[x]), ...t.slides.map(slideText)]; });
    const v = wanted.length ? await embedder.embed(texts) : [];
    let at = 0;
    for (const a of wanted) {
      const t = byId.get(a.id)!;
      const own = payloadOf(t, embedder.model);
      const vectors = Object.fromEntries(ASPECT_NAMES.map((x) => [x, v[at++]!])) as Vectors;
      fresh.push([{ id: t.id, vectors, payload: own }, ...t.slides.map((s) => ({ id: slidePointId(t.id, s.id), vectors: { fits: v[at++]! }, payload: slidePayload(t, s, own) }))]);
    }
  } catch (e) {
    for (const a of wanted) failed.add(a.id);
    errors.push(`${wanted.map((a) => a.slug).join(', ')}: ${(e as Error).message}`);
  }
  for (const points of fresh) await store.put(points);
  for (const a of actions) {
    if (a.kind !== 'update') continue;
    const t = byId.get(a.id)!;
    const own = payloadOf(t, embedder.model);
    await store.setPayload(t.id, own);
    for (const s of t.slides) await store.setPayload(slidePointId(t.id, s.id), slidePayload(t, s, own));
  }

  const syncedAt = (args.now?.() ?? new Date()).toISOString();
  const touched = new Set(actions.filter((a) => a.kind !== 'same').map((a) => a.id));
  let changed = false;
  for (const t of catalog.templates) {
    if (failed.has(t.id)) continue;
    const next: Omit<TemplateIndexState, 'syncedAt'> = isLive(t) ? { state: 'indexed' } : t.check.ok || t.status === 'draft' || t.status === 'removed' ? { state: 'not_indexed' } : { state: 'failed', problems: t.check.problems.slice(0, 10) };
    const asked = t.status === 'reindex' && isLive(t);
    await editInfo(root, t.slug, (info) => {
      const { syncedAt: when, ...old } = (info.index ?? {}) as Partial<TemplateIndexState>;
      const same = JSON.stringify(old) === JSON.stringify(next) && !touched.has(t.id);
      return { ...info, ...(asked && info.status === 'reindex' ? { status: 'ready_to_publish' } : {}), index: { ...next, syncedAt: same && when ? when : syncedAt } };
    }).catch((e: Error) => { errors.push(`${t.slug}: the index is right, but info.json could not be updated (${e.message})`); });
    if (asked) { t.status = 'ready_to_publish'; changed = true; }
  }
  if (changed) await writeJson(file, catalog);
  return { actions, errors };
}
