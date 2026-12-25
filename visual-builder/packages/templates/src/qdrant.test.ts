import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, test } from 'vitest';
import { KIND, qdrantStore, type Payload, type Vectors } from './qdrant.ts';

// Against a real Qdrant, in a collection of its own; skipped when none runs (`npm run qdrant`).
const url = process.env.QDRANT_URL || 'http://127.0.0.1:6333';
const up = await fetch(url, { signal: AbortSignal.timeout(1000) }).then((r) => r.ok, () => false);
const collection = `test_${randomUUID()}`;
const store = qdrantStore({ qdrantUrl: url, collection });

const payload = (slug: string, over: Partial<Payload> = {}): Payload => ({
  kind: KIND, slug, name: slug, version: 1, contentShapes: ['steps'], postTypes: ['guide'], density: 'normal', pointsMin: 4, pointsMax: 8, structure: [1], needsPhoto: false, needsIllustration: false, canRecolor: true,
  styleTags: [], useCaseTags: [], colorFamily: [], texts: { fits: '', style: '', useCases: '', feel: '' }, embedHash: 'e', fieldsHash: 'f', ...over,
});
const X = [1, 0, 0], Y = [0, 1, 0];
const all = (v: number[]): Vectors => ({ fits: v, style: v, useCases: v, feel: v });
const A = randomUUID(), B = randomUUID(), C = randomUUID();

describe.skipIf(!up)('Qdrant', () => {
  afterAll(async () => { await fetch(`${url}/collections/${collection}`, { method: 'DELETE' }); });

  test('an index that does not exist yet is empty, not an error', async () => {
    expect((await store.list()).size).toBe(0);
    expect(await store.search(all(X), {}, 3)).toEqual([]);
  });

  test('scores add up by weight, and filters leave out what cannot work', async () => {
    await store.put([{ id: A, vectors: { ...all(Y), fits: X }, payload: payload('content', { colorFamily: ['blue'] }) }]);
    await store.put([{ id: B, vectors: { ...all(Y), style: X }, payload: payload('look', { pointsMax: 5 }) }]);
    await store.put([{ id: C, vectors: all(X), payload: payload('photo', { needsPhoto: true, canRecolor: false, contentShapes: ['story'] }) }]);
    const hits = await store.search(all(X), {}, 3);
    expect(hits.map((h) => h.id)).toEqual([C, A, B]);
    expect(hits.map((h) => Number(h.score.toFixed(3)))).toEqual([1, 0.4, 0.3]);
    const ids = async (f: Partial<Parameters<typeof store.search>[1]>) => (await store.search(all(X), f, 3)).map((h) => h.id);
    expect(await ids({ hasPhoto: false })).toEqual([A, B]);
    expect(await ids({ mustRecolor: true, points: 7 })).toEqual([A]);
    expect(await ids({ contentShape: 'story' })).toEqual([C]);
    expect((await store.search(all(X), { colorFamily: ['blue'] }, 3)).find((h) => h.id === A)!.score).toBeCloseTo(0.43, 3);
  });

  test('putting an id again replaces it; fields change alone; removing takes it out', async () => {
    await store.put([{ id: A, vectors: all(X), payload: payload('content', { colorFamily: ['red'] }) }]);
    await store.setPayload(A, payload('renamed'));
    const list = await store.list();
    expect(list.size).toBe(3);
    expect(list.get(A)).toEqual(payload('renamed'));
    await store.remove([A, B]);
    expect([...(await store.list()).keys()]).toEqual([C]);
  });

  test('another vector size makes the collection anew; a foreign collection is refused', async () => {
    await store.put([{ id: A, vectors: all([1, 0]), payload: payload('small') }]);
    expect([...(await store.list()).keys()]).toEqual([A]);
    const other = `${collection}_other`;
    await fetch(`${url}/collections/${other}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ vectors: { size: 2, distance: 'Dot' } }) });
    await expect(qdrantStore({ qdrantUrl: url, collection: other }).put([{ id: A, vectors: all(X), payload: payload('x') }])).rejects.toThrow('holds something else');
    await fetch(`${url}/collections/${other}`, { method: 'DELETE' });
  });

  // The carousel's templates are on the same server, in a collection with the same four vectors.
  test("another index with the same vectors is neither read, emptied nor made anew", async () => {
    const other = `${collection}_carousel`, id = randomUUID();
    const mine = qdrantStore({ qdrantUrl: url, collection: other });
    await mine.put([{ id, vectors: all(X), payload: payload('x') }]);
    await mine.setPayload(id, { ...payload('x'), kind: 'template' } as never);
    await expect(mine.list()).rejects.toThrow('holds something else');
    await expect(mine.put([{ id: A, vectors: all([1, 0]), payload: payload('y') }])).rejects.toThrow('holds something else');
    const { result } = await (await fetch(`${url}/collections/${other}`)).json() as { result: { points_count: number } };
    expect(result.points_count).toBe(1);
    await fetch(`${url}/collections/${other}`, { method: 'DELETE' });
  });
});
