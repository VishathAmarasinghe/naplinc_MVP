import type { IndexSettings } from './settings.ts';

/** The four search texts, each a vector of its own, with its share of the score. */
export const ASPECTS = { fits: 0.4, style: 0.3, useCases: 0.15, feel: 0.15 } as const;
export type Aspect = keyof typeof ASPECTS;
export const ASPECT_NAMES = Object.keys(ASPECTS) as Aspect[];

/** A template has all four; a slide only `fits`: how it looks is its template's matter. */
export type Vectors = { fits: number[] } & Partial<Record<Aspect, number[]>>;
export type Payload = {
  /** What the entry is: a whole template, or one slide of it (`template` is then its template's id). */
  kind: 'template' | 'slide'; template?: string; slide?: string;
  slug: string; name: string; version: number;
  contentShapes: string[]; slidesMin: number; slidesMax: number;
  needsPhoto: boolean; needsIllustration: boolean; canRecolor: boolean;
  styleTags: string[]; useCaseTags: string[]; colorFamily: string[];
  texts: { fits: string } & Partial<Record<Aspect, string>>;
  /** What the vectors and the other fields were made from. */
  embedHash: string; fieldsHash: string;
};
export type SearchFilter = { kind: Payload['kind']; contentShape?: string; slides?: number; hasPhoto?: boolean; mustRecolor?: boolean; colorFamily?: string[] };

export type Point = { id: string; vectors: Vectors; payload: Payload };

export interface VectorStore {
  /** Every entry in the index; empty when the collection does not exist yet. */
  list(): Promise<Map<string, Payload>>;
  /** Adds or replaces entries together: a template and its slides. */
  put(points: Point[]): Promise<void>;
  setPayload(id: string, payload: Payload): Promise<void>;
  remove(ids: string[]): Promise<void>;
  search(vectors: Vectors, filter: SearchFilter, limit: number): Promise<{ id: string; score: number }[]>;
}

/** A matching colour adds this much: enough to order near-equal templates, not to beat a better one. */
const COLOR_BOOST = 0.03;
/** Every list must hold every template that passes the filter: one missing from a list scores 0 there. */
const ALL = 1000;

type CollectionInfo = { config: { params: { vectors: Record<string, { size: number }> } } };

/** The index in Qdrant, over its REST API. */
export function qdrantStore({ qdrantUrl, qdrantKey, collection }: Pick<IndexSettings, 'qdrantUrl' | 'qdrantKey' | 'collection'>): VectorStore {
  const base = `/collections/${encodeURIComponent(collection)}`;
  async function call<T>(method: string, path: string, body?: unknown, missingOk = false): Promise<T | null> {
    const res = await fetch(`${qdrantUrl}${path}`, {
      method, signal: AbortSignal.timeout(10_000),
      headers: { 'content-type': 'application/json', ...(qdrantKey ? { 'api-key': qdrantKey } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }).catch((e: Error) => { throw new Error(`Qdrant does not answer at ${qdrantUrl} (${(e.cause as { code?: string } | undefined)?.code ?? e.message})`); });
    if (res.status === 404 && missingOk) return null;
    const json = await res.json().catch(() => null) as { result?: T; status?: { error?: string } } | null;
    if (!res.ok) throw new Error(`Qdrant ${method} ${path}: ${res.status} ${json?.status?.error ?? ''}`.trim());
    return json?.result ?? null;
  }

  /** The collection for vectors of this size. One of another embedding model is made anew: it is all built from the catalog. */
  async function ensure(size: number): Promise<void> {
    const info = await call<CollectionInfo>('GET', base, undefined, true);
    if (info) {
      const vectors = info.config.params.vectors;
      const ours = Object.keys(vectors).sort().join() === [...ASPECT_NAMES].sort().join();
      if (!ours) throw new Error(`the Qdrant collection "${collection}" holds something else; set QDRANT_COLLECTION to another name`);
      if (ASPECT_NAMES.every((a) => vectors[a]!.size === size)) return;
      await call('DELETE', base);
    }
    await call('PUT', base, { vectors: Object.fromEntries(ASPECT_NAMES.map((a) => [a, { size, distance: 'Cosine' }])) });
    const fields = { kind: 'keyword', contentShapes: 'keyword', colorFamily: 'keyword', slidesMin: 'integer', slidesMax: 'integer', needsPhoto: 'bool', canRecolor: 'bool' };
    for (const [field_name, field_schema] of Object.entries(fields)) await call('PUT', `${base}/index?wait=true`, { field_name, field_schema });
  }

  return {
    async list() {
      const out = new Map<string, Payload>();
      let offset: string | null = null;
      do {
        const page: { points: { id: string; payload: Payload }[]; next_page_offset: string | null } | null =
          await call('POST', `${base}/points/scroll`, { limit: 256, with_payload: true, with_vector: false, ...(offset ? { offset } : {}) }, true);
        for (const p of page?.points ?? []) out.set(String(p.id), p.payload);
        offset = page?.next_page_offset ?? null;
      } while (offset);
      return out;
    },
    async put(points) {
      if (!points.length) return;
      await ensure(points[0]!.vectors.fits.length);
      // Replaces the whole entries, vectors and fields, in one step: there is no moment without them.
      await call('PUT', `${base}/points?wait=true`, { points: points.map(({ id, vectors: vector, payload }) => ({ id, vector, payload })) });
    },
    async setPayload(id, payload) { await call('PUT', `${base}/points/payload?wait=true`, { payload, points: [id] }); },
    async remove(ids) { if (ids.length) await call('POST', `${base}/points/delete?wait=true`, { points: ids }); },
    async search(vectors, f, limit) {
      // The sides asked about share the whole score between them.
      const sides = ASPECT_NAMES.filter((a) => vectors[a]);
      const whole = sides.reduce((a, x) => a + ASPECTS[x], 0);
      const must = [
        { key: 'kind', match: { value: f.kind } },
        ...(f.contentShape ? [{ key: 'contentShapes', match: { value: f.contentShape } }] : []),
        ...(f.slides ? [{ key: 'slidesMin', range: { lte: f.slides } }, { key: 'slidesMax', range: { gte: f.slides } }] : []),
        ...(f.hasPhoto === false ? [{ key: 'needsPhoto', match: { value: false } }] : []),
        ...(f.mustRecolor ? [{ key: 'canRecolor', match: { value: true } }] : []),
      ];
      const r = await call<{ points: { id: string; score: number }[] }>('POST', `${base}/points/query`, {
        prefetch: sides.map((using) => ({ query: vectors[using], using, limit: ALL, params: { exact: true }, filter: { must } })),
        query: { formula: { sum: [
          ...sides.map((a, i) => ({ mult: [ASPECTS[a] / whole, `$score[${i}]`] })),
          ...(f.colorFamily?.length ? [{ mult: [COLOR_BOOST, { key: 'colorFamily', match: { any: f.colorFamily } }] }] : []),
        ] } },
        limit,
      }, true);
      return (r?.points ?? []).map((p) => ({ id: String(p.id), score: p.score }));
    },
  };
}
