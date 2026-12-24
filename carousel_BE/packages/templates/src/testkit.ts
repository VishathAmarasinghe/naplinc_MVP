// Test helpers (not exported from the package): a templates folder of its own, a fake browser, index and embedder.
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { onTestFinished } from 'vitest';
import { loadBrand, type PageMeasurement } from '@vb/schema';
import brandJson from '../../../workspace/brand.json' with { type: 'json' };
import type { Studio } from './build.ts';
import type { Embedder } from './embed.ts';
import type { Payload, Point, SearchFilter, VectorStore, Vectors } from './qdrant.ts';

export const brand = loadBrand(brandJson);
const REAL = fileURLToPath(new URL('../../../templates', import.meta.url));

/** A copy of beige-line-art under each name, published, without id or index state. */
export async function tempTemplates(...slugs: string[]) {
  const root = await mkdtemp(join(tmpdir(), 'templates-'));
  onTestFinished(() => rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  const info = (slug: string) => join(root, slug, 'info.json');
  const read = async (slug: string) => JSON.parse(await readFile(info(slug), 'utf8'));
  const edit = async (slug: string, change: (i: any) => void) => { const i = await read(slug); change(i); await writeFile(info(slug), JSON.stringify(i, null, 2)); };
  for (const slug of slugs) {
    await cp(join(REAL, 'beige-line-art'), join(root, slug), { recursive: true });
    await edit(slug, (i) => { delete i.id; delete i.index; delete i.family; i.status = 'ready_to_publish'; });
  }
  return { root, file: join(root, 'catalog.json'), read, edit };
}

export function fakeStudio(): Studio & { shots: number } {
  const studio = {
    brand, shots: 0, diff: () => ({ diffPixels: 0, percent: 0 }),
    measurer: {
      measure: async (_html: string, pageId: string): Promise<PageMeasurement> => ({ pageId, w: 1080, h: 1350, nodes: [], fontsReady: true }),
      screenshot: async () => { studio.shots++; return Buffer.from('png'); },
    },
  };
  return studio;
}

export function fakeEmbedder(model = 'fake'): Embedder & { calls: string[][]; fail: boolean } {
  const e = { model, calls: [] as string[][], fail: false, embed: async (texts: string[]) => {
    if (e.fail) throw new Error('refused');
    e.calls.push(texts);
    return texts.map((t) => [t.length, 1]);
  } };
  return e;
}

export function memoryStore(): VectorStore & { points: Map<string, { vectors: Vectors; payload: Payload }>; down: boolean; templates(): string[] } {
  const points = new Map<string, { vectors: Vectors; payload: Payload }>();
  const up = () => { if (s.down) throw new Error('Qdrant does not answer'); };
  const s = {
    points, down: false,
    list: async () => { up(); return new Map([...points].map(([id, p]) => [id, p.payload])); },
    put: async (all: Point[]) => { up(); for (const { id, vectors, payload } of all) points.set(id, { vectors, payload }); },
    setPayload: async (id: string, payload: Payload) => { up(); points.get(id)!.payload = payload; },
    remove: async (ids: string[]) => { up(); ids.forEach((id) => points.delete(id)); },
    search: async (_v: Vectors, f: SearchFilter, limit: number) => { up(); return [...points].filter(([, p]) => p.payload.kind === f.kind).slice(0, limit).map(([id]) => ({ id, score: 0.5 })); },
    /** The entries of whole templates. */
    templates: () => [...points].filter(([, p]) => p.payload.kind === 'template').map(([id]) => id),
  };
  return s;
}
