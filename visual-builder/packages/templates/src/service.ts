import { watch, type FSWatcher } from 'node:fs';
import { dirname } from 'node:path';
import { buildCatalog, type Studio } from './build.ts';
import { openaiEmbedder, type Embedder } from './embed.ts';
import { qdrantStore, type VectorStore } from './qdrant.ts';
import { templateLibrary, type TemplateLibrary } from './library.ts';
import { findTemplates, rankTemplates, type FindResult, type FindTemplates } from './search.ts';
import type { IndexSettings } from './settings.ts';
import { syncIndex, type SyncResult } from './sync.ts';

export type SyncReport = SyncResult & { at: string; ok: boolean };
export type TemplateIndex = {
  sync(): Promise<SyncReport>;
  find(query: FindTemplates): Promise<FindResult>;
  /** The ids of all templates for a user's own words, best first. Asks OpenAI for one embedding, once per wording. */
  rank(text: string): Promise<string[]>;
  last(): SyncReport | null;
  /** What the design agent works with. */
  library: TemplateLibrary;
  settings: Pick<IndexSettings, 'catalog' | 'collection' | 'embeddingModel'>;
  close(): void;
};

const RETRY_MS = [5_000, 15_000, 60_000, 300_000];
const SETTLE_MS = 1_000;
/** Files the build itself writes, and editors' temporary ones. */
const OWN_FILES = /(^|[\\/])(previews([\\/]|$)|catalog\.json|overview\.jpg|\.)|\.tmp|~$/;

/** Keeps the index in line with the templates: now, after every saved file (when watching), and again after a failure. */
export function startTemplateIndex(settings: IndexSettings, studio: Studio, over: { store?: VectorStore; embedder?: Embedder; log?: (line: string) => void } = {}): TemplateIndex {
  const store = over.store ?? qdrantStore(settings);
  const embedder = over.embedder ?? openaiEmbedder(settings);
  const log = over.log ?? ((line) => console.log(`[templates] ${line}`));
  let last: SyncReport | null = null;
  let queue: Promise<unknown> = Promise.resolve();
  let retry: NodeJS.Timeout | undefined;
  let settle: NodeJS.Timeout | undefined;
  let failures = 0;
  let closed = false;

  async function once(): Promise<SyncReport> {
    let r: SyncResult;
    try {
      const { catalog } = await buildCatalog(settings.catalog, studio);
      for (const b of catalog.broken) log(`${b.slug} cannot be read: ${b.problems.join('; ')}`);
      for (const t of catalog.templates) if (!t.check.ok && t.status !== 'draft' && t.status !== 'removed') log(`${t.slug} fails its checks: ${t.check.problems.slice(0, 3).join('; ')}`);
      r = await syncIndex({ file: settings.catalog, catalog, store, embedder });
    } catch (e) {
      r = { actions: [], errors: [(e as Error).message] };
    }
    for (const a of r.actions) if (a.kind !== 'same') log(`${a.kind} ${a.slug} (${a.why})`);
    for (const e of r.errors) log(`problem: ${e}`);
    clearTimeout(retry);
    if (!r.errors.length) failures = 0;
    else if (!closed) {
      const wait = RETRY_MS[Math.min(failures++, RETRY_MS.length - 1)]!;
      log(`next try in ${wait / 1000} s`);
      retry = setTimeout(() => void sync(), wait);
      retry.unref();
    }
    last = { ...r, at: new Date().toISOString(), ok: !r.errors.length };
    return last;
  }
  /** One at a time, in order. */
  const sync = (): Promise<SyncReport> => {
    const run = queue.then(once);
    queue = run.catch(() => undefined);
    return run;
  };

  let watcher: FSWatcher | undefined;
  if (settings.watch) {
    try {
      watcher = watch(dirname(settings.catalog), { recursive: true }, (_event, file) => {
        if (!file || OWN_FILES.test(String(file))) return;
        clearTimeout(settle);
        settle = setTimeout(() => void sync(), SETTLE_MS);
      });
      watcher.on('error', (e) => log(`watching stopped: ${(e as Error).message}`));
    } catch (e) { log(`cannot watch the templates: ${(e as Error).message}`); }
  }
  void sync().then((r) => { if (r.ok) log(`index "${settings.collection}" holds ${r.actions.filter((a) => a.kind !== 'delete').length} templates${watcher ? '; watching for changes' : ''}`); });

  const deps = { catalog: settings.catalog, store, embedder };
  const find = (query: FindTemplates) => findTemplates(query, deps);
  const asked = new Map<string, number[]>();
  return {
    sync, last: () => last, find,
    rank: (text) => rankTemplates(text, { store, embedder, asked }),
    library: templateLibrary(settings.catalog, { find }),
    settings: { catalog: settings.catalog, collection: settings.collection, embeddingModel: settings.embeddingModel },
    close: () => { closed = true; clearTimeout(retry); clearTimeout(settle); watcher?.close(); },
  };
}
