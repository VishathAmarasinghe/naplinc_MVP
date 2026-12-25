/**
 * How often the search finds a right template: 30 searches (template-searches.json), whose right answers were written down
 * before the first run. Run `npm run templates:sync` first. Costs one small embedding request.
 * Usage: npm run templates:measure [-- --free]      --free: word counts instead of real embeddings, in a collection of
 * its own that is deleted at the end. It proves that everything works together, not how good the search is.
 */
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { bagOfWordsEmbed } from '@vb/agent';
import { ASPECT_NAMES, findTemplates, indexSettings, isLive, loadDotEnv, openaiEmbedder, payloadOf, qdrantStore, readCatalog, type Embedder, type FindTemplates, type Vectors } from '@vb/templates';

const GOAL = 0.9;
const root = fileURLToPath(new URL('..', import.meta.url));
loadDotEnv(root);
const free = process.argv.includes('--free');
const base = indexSettings(root);
const settings = free ? { ...base, collection: `test_measure_${randomUUID()}` } : base;
const store = qdrantStore(settings);
const embedder: Embedder = free ? { model: 'words', embed: bagOfWordsEmbed } : openaiEmbedder(settings);
const searches = JSON.parse(await readFile(new URL('./template-searches.json', import.meta.url), 'utf8')) as { query: FindTemplates; expect: string[] }[];

// Every text of every search in one request; the search then takes them from here.
const known = new Map<string, number[]>();
const texts = searches.flatMap(({ query }) => ASPECT_NAMES.map((a) => query[a]));
(await embedder.embed(texts)).forEach((v, i) => known.set(texts[i]!, v));
const cached: Embedder = { model: embedder.model, embed: async (ts) => ts.map((t) => known.get(t)!) };

try {
  if (free) {
    const live = (await readCatalog(settings.catalog))!.templates.filter(isLive);
    const v = await embedder.embed(live.flatMap((t) => ASPECT_NAMES.map((a) => t.embed[a])));
    await store.put(live.map((t, i) => ({ id: t.id, vectors: Object.fromEntries(ASPECT_NAMES.map((a, n) => [a, v[i * ASPECT_NAMES.length + n]!])) as Vectors, payload: payloadOf(t, embedder.model) })));
  }
  let first = 0, top3 = 0;
  for (const { query, expect } of searches) {
    const r = await findTemplates(query, { catalog: settings.catalog, store, embedder: cached, limit: 10 });
    if (!r.ranked) throw new Error(r.problem);
    const slugs = r.found.map((f) => f.template.slug);
    const at = slugs.findIndex((s) => expect.includes(s));
    if (at === 0) first++;
    if (at >= 0 && at < 3) top3++;
    console.log(`${at < 0 ? '10+' : String(at + 1).padStart(3)}  ${query.fits}${at === 0 ? '' : `\n       wanted ${expect.join(' or ')}; got ${slugs.slice(0, 3).join(', ')}`}`);
  }
  console.log(`right template first: ${first} of ${searches.length}; in the first three: ${top3} of ${searches.length}`);
  if (!free && top3 / searches.length < GOAL) process.exitCode = 1;
} finally {
  if (free) await fetch(`${settings.qdrantUrl}/collections/${settings.collection}`, { method: 'DELETE' });
}
