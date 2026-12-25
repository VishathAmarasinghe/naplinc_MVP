import { dirname } from 'node:path';
import type { TemplateIndexState } from '@vb/schema';
import { hash, type Catalog, type CatalogEntry } from './build.ts';
import type { Embedder } from './embed.ts';
import { editInfo, writeJson } from './load.ts';
import { ASPECT_NAMES, KIND, type Payload, type Point, type VectorStore, type Vectors } from './qdrant.ts';

export type SyncAction = { kind: 'add' | 'replace' | 'update' | 'delete' | 'same'; id: string; slug: string; why: string };

/** In the index: published (or to be indexed again) and without problems. */
export const isLive = (t: CatalogEntry) => (t.status === 'ready_to_publish' || t.status === 'reindex') && t.check.ok;

export function payloadOf(t: CatalogEntry, model: string): Payload {
  const texts = Object.fromEntries(ASPECT_NAMES.map((a) => [a, t.embed[a]])) as Payload['texts'];
  const { filters: f, metadata: m } = t;
  const fields = {
    kind: KIND, slug: t.slug, name: t.name, version: t.version, contentShapes: f.contentShapes, postTypes: m.postTypes, density: f.density, pointsMin: f.points.min, pointsMax: f.points.max,
    needsPhoto: f.needsPhoto, needsIllustration: f.needsIllustration, canRecolor: m.canRecolor,
    styleTags: m.styleTags, useCaseTags: m.useCaseTags, colorFamily: m.colorFamily, structure: m.structure, texts,
  } as const;
  return { ...fields, embedHash: hash([model, texts]), fieldsHash: hash(fields) };
}

/** What makes the index match the catalog. Comparing both, not reacting to edits, also repairs what an earlier run missed. */
export function planSync(catalog: Catalog, stored: Map<string, Payload>, model: string): SyncAction[] {
  const out: SyncAction[] = [];
  const known = new Map(catalog.templates.map((t) => [t.id, t]));
  for (const t of catalog.templates.filter(isLive)) {
    const old = stored.get(t.id);
    const now = payloadOf(t, model);
    const [kind, why]: [SyncAction['kind'], string] = !old ? ['add', 'new in the index']
      : t.status === 'reindex' ? ['replace', 'reindex asked for']
        : old.embedHash !== now.embedHash ? ['replace', 'search texts or embedding model changed']
          : old.fieldsHash !== now.fieldsHash ? ['update', 'other fields changed'] : ['same', 'unchanged'];
    out.push({ kind, id: t.id, slug: t.slug, why });
  }
  for (const [id, p] of stored) {
    const t = known.get(id);
    if (t && isLive(t)) continue;
    out.push({ kind: 'delete', id, slug: t?.slug ?? p.slug, why: !t ? 'folder gone or unreadable' : t.check.ok ? `status is ${t.status}` : 'it fails its checks' });
  }
  return out;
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
  await store.remove(actions.filter((a) => a.kind === 'delete').map((a) => a.id));
  const byId = new Map(catalog.templates.map((t) => [t.id, t]));
  const fresh: Point[] = [];
  // Every embedding first, in one request: after a change of model the collection is made anew with the first one saved.
  const wanted = actions.filter((a) => a.kind === 'add' || a.kind === 'replace');
  try {
    const v = wanted.length ? await embedder.embed(wanted.flatMap((a) => ASPECT_NAMES.map((x) => byId.get(a.id)!.embed[x]))) : [];
    wanted.forEach((a, i) => {
      const vectors = Object.fromEntries(ASPECT_NAMES.map((x, n) => [x, v[i * ASPECT_NAMES.length + n]!])) as Vectors;
      fresh.push({ id: a.id, vectors, payload: payloadOf(byId.get(a.id)!, embedder.model) });
    });
  } catch (e) {
    for (const a of wanted) failed.add(a.id);
    errors.push(`${wanted.map((a) => a.slug).join(', ')}: ${(e as Error).message}`);
  }
  await store.put(fresh);
  for (const a of actions) {
    if (a.kind !== 'update') continue;
    await store.setPayload(a.id, payloadOf(byId.get(a.id)!, embedder.model));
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
