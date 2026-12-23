import { readdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

export type IconHit = { name: `tabler:${string}`; score: number };

export interface IconIndex {
  search(query: string, limit?: number): IconHit[];
  /** SVG markup for 'tabler:<name>' (or a bare name). */
  get(name: string): string | undefined;
  has(name: string): boolean;
}

const STOPWORDS = new Set(['a', 'an', 'the', 'and', 'or', 'of', 'for', 'to', 'in', 'on', 'with', 'at', 'by', 'icon', 'my', 'your']);

const bare = (name: string) => (name.startsWith('tabler:') ? name.slice('tabler:'.length) : name);

/** Drops the size and class attributes from the root <svg> and folds the markup onto one line. */
export function cleanSvg(svg: string): string {
  const oneLine = svg.replace(/\s*\n\s*/g, ' ').replace(/\s+>/g, '>').replace(/\s+\/>/g, '/>').trim();
  return oneLine.replace(/^<svg\b[^>]*>/, (open) => open.replace(/\s(?:width|height|class)="[^"]*"/g, ''));
}

export const queryTokens = (query: string) =>
  query.toLowerCase().split(/[^a-z]+/).filter((t) => t !== '' && !STOPWORDS.has(t));

/** Icon names for meanings the set has no word for ("deploy" → rocket): best first. Keys are words or short phrases. */
export type IconSynonyms = Record<string, string[]>;

/** The first icon a synonym names ranks just under an exact icon name; each later one a little lower. */
const SYNONYM_SCORE = 90;
const SYNONYM_STEP = 5;
/** Words that ask for the struck-through "-off" version of an icon. */
const NEGATIVE = new Set(['off', 'no', 'not', 'without', 'disable', 'disabled', 'stop', 'never', 'forbidden']);

/** What a struck-through icon gains when the query asks for one: enough to pass the plain icon's exact name. */
const NEGATIVE_BONUS = 60;

type Entry = { name: string; words: string[]; keywords: string[] };

/** Per token: exact icon name 100, a whole word of it 50, the start of a word 30, letters inside one 5; plus exact keyword 20, else keyword prefix 10. */
function tokenScore(e: Entry, t: string): number {
  let total = 0;
  const named = e.name === t || e.words.includes(t);
  if (e.name === t) total += 100;
  else if (named) total += 50; // a whole word of the name: smart-key for "key"
  else if (e.words.some((w) => w.startsWith(t))) total += 30; // the start of a longer word: keyboard for "key"
  else if (e.name.includes(t)) total += 5; // letters inside a word: message for "age"
  if (e.keywords.includes(t)) total += 20;
  else if (e.keywords.some((k) => k.startsWith(t))) total += 10;
  // A company's logo is never a meaning ("meeting" is not Zoom); it counts in full only when its name is asked for.
  return e.words[0] === 'brand' && !named ? total / 2 : total;
}

/** Simpler forms of a word, tried only when the word itself finds nothing: boundaries → boundary, deploys → deploy. */
function simplerForms(t: string): string[] {
  const out: string[] = [];
  if (t.endsWith('ies')) out.push(`${t.slice(0, -3)}y`);
  if (t.endsWith('es')) out.push(t.slice(0, -2));
  if (t.endsWith('s') && !t.endsWith('ss')) out.push(t.slice(0, -1));
  if (t.endsWith('ing')) out.push(t.slice(0, -3), `${t.slice(0, -3)}e`);
  if (t.endsWith('ed')) out.push(t.slice(0, -2), t.slice(0, -1));
  return out.filter((f) => f.length >= 3);
}

async function readJson<T>(file: string, fallback: T): Promise<T> {
  try { return JSON.parse(await readFile(file, 'utf8')) as T; } catch { return fallback; }
}

/** Loads `<dir>/*.svg`, `<dir>/keywords.json` and the synonym map (`synonyms.json` beside the set's folder) once. */
export async function createIconIndex(dir: string, opts: { synonymsFile?: string } = {}): Promise<IconIndex> {
  const files = (await readdir(dir)).filter((f) => f.endsWith('.svg')).sort();
  const svgs = new Map<string, string>();
  await Promise.all(files.map(async (f) => svgs.set(f.slice(0, -4), cleanSvg(await readFile(join(dir, f), 'utf8')))));
  // An icon set without keywords or synonyms still searches by name.
  const keywords = await readJson<Record<string, string[]>>(join(dir, 'keywords.json'), {});
  const synonyms = new Map(Object.entries(await readJson<IconSynonyms>(opts.synonymsFile ?? join(dirname(dir), 'synonyms.json'), {}))
    .map(([k, names]) => [queryTokens(k).join(' '), names.filter((n) => svgs.has(n))] as const));
  const phrases = [...synonyms.keys()].filter((k) => k.includes(' '));
  const entries: Entry[] = [...svgs.keys()].sort().map((name) => ({ name, words: name.split('-'), keywords: (keywords[name] ?? []).map((k) => k.toLowerCase()) }));
  const inName = (t: string) => entries.some((e) => e.words.includes(t));
  const known = (t: string) => inName(t) || synonyms.has(t) || entries.some((e) => e.keywords.includes(t));
  /** The word as asked when an icon or synonym has it; else a simpler form with synonyms (waiting → wait); else any form the set knows. */
  const settle = (t: string) => {
    if (synonyms.has(t) || inName(t)) return t;
    const forms = simplerForms(t);
    return forms.find((f) => synonyms.has(f)) ?? (known(t) ? t : forms.find(known) ?? t);
  };

  return {
    search(query, limit = 12) {
      const asked = queryTokens(query);
      if (asked.length === 0) return [];
      const tokens = asked.map(settle);
      const line = ` ${tokens.join(' ')} `;
      const phrasesAsked = phrases.filter((p) => line.includes(` ${p} `));
      const synonymScore = (key: string, name: string) => {
        const i = synonyms.get(key)?.indexOf(name) ?? -1;
        return i < 0 ? 0 : SYNONYM_SCORE - i * SYNONYM_STEP;
      };
      const negative = asked.some((t) => NEGATIVE.has(t));
      const hits: (IconHit & { words: number })[] = [];
      for (const e of entries) {
        // Per word the better of its own match and its synonym rank, so the synonym map's order holds.
        let s = tokens.reduce((sum, t) => sum + Math.max(tokenScore(e, t), synonymScore(t, e.name)), 0)
          + phrasesAsked.reduce((sum, p) => sum + synonymScore(p, e.name), 0);
        if (e.words.at(-1) === 'off' && s > 0) s = negative ? s + NEGATIVE_BONUS : s / 2; // a struck-through icon says the opposite
        if (s > 0) hits.push({ name: `tabler:${e.name}`, score: s, words: e.words.length });
      }
      // Equal scores: the plainer icon first (calendar before calendar-cancel), then by name.
      hits.sort((a, b) => b.score - a.score || a.words - b.words || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
      return hits.slice(0, Math.max(0, limit)).map(({ name, score }) => ({ name, score }));
    },
    get: (name) => svgs.get(bare(name)),
    has: (name) => svgs.has(bare(name)),
  };
}

/**
 * The icons a page may use for a meaning, best first (vb4 P3.1): the top `limit` hits, without the ones that match far
 * worse than the best. An exact icon name ("tabler:key") is that icon.
 */
export function iconCandidates(icons: IconIndex, query: string, limit: number): string[] {
  const exact = query.trim().toLowerCase().replace(/^tabler:/, '');
  if (query.trim().startsWith('tabler:') && icons.has(exact)) return [`tabler:${exact}`];
  const hits = icons.search(query, limit);
  return hits.filter((h) => h.score >= hits[0]!.score / 2).map((h) => h.name);
}

/** An index with no icons, for a workspace where `npm run sync-assets` has not run yet. */
export const emptyIconIndex: IconIndex = { search: () => [], get: () => undefined, has: () => false };
