import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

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

/** Per token: exact icon name 100, else name contains it 30; plus exact keyword 20, else keyword prefix 10. */
function score(name: string, keywords: string[], tokens: string[]): number {
  let total = 0;
  for (const t of tokens) {
    if (name === t) total += 100;
    else if (name.split('-').includes(t)) total += 50; // a whole word of the name: smart-key for "key"
    else if (name.includes(t)) total += 30; // letters inside a longer word: keyboard for "key"
    if (keywords.includes(t)) total += 20;
    else if (keywords.some((k) => k.startsWith(t))) total += 10;
  }
  return total;
}

/** Loads `<dir>/*.svg` and `<dir>/keywords.json` once. */
export async function createIconIndex(dir: string): Promise<IconIndex> {
  const files = (await readdir(dir)).filter((f) => f.endsWith('.svg')).sort();
  const svgs = new Map<string, string>();
  await Promise.all(files.map(async (f) => svgs.set(f.slice(0, -4), cleanSvg(await readFile(join(dir, f), 'utf8')))));
  let keywords: Record<string, string[]> = {};
  try {
    keywords = JSON.parse(await readFile(join(dir, 'keywords.json'), 'utf8')) as Record<string, string[]>;
  } catch { /* an icon set without keywords still searches by name */ }
  const entries = [...svgs.keys()].sort().map((name) => ({ name, keywords: (keywords[name] ?? []).map((k) => k.toLowerCase()) }));

  return {
    search(query, limit = 12) {
      const tokens = queryTokens(query);
      if (tokens.length === 0) return [];
      const hits: IconHit[] = [];
      for (const e of entries) {
        const s = score(e.name, e.keywords, tokens);
        if (s > 0) hits.push({ name: `tabler:${e.name}`, score: s });
      }
      hits.sort((a, b) => b.score - a.score || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
      return hits.slice(0, Math.max(0, limit));
    },
    get: (name) => svgs.get(bare(name)),
    has: (name) => svgs.has(bare(name)),
  };
}

/** An index with no icons, for a workspace where `npm run sync-assets` has not run yet. */
export const emptyIconIndex: IconIndex = { search: () => [], get: () => undefined, has: () => false };
