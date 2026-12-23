import type { LibraryItem, LibraryPick } from '@vb/schema';

export type PickArgs = {
  format: 'single' | 'carousel'; topicTags: string[]; pinned?: { itemId: string; closeness: 'loose' | 'close' };
  count?: number; enabled?: boolean; seed: number;
};

const DEFAULT_COUNT = 4;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(xs: T[], seed: number): T[] {
  const rand = mulberry32(seed);
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

const norm = (t: string) => t.trim().toLowerCase();

function jaccardDistance(a: string[], b: string[]): number {
  const A = new Set(a.map(norm));
  const B = new Set(b.map(norm));
  const union = new Set([...A, ...B]).size;
  if (!union) return 0;
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  return 1 - inter / union;
}

/**
 * Choose library items for a run: right format, scored by goodFor overlap with the topic tags, then greedily
 * by score + 2 × style distance to the closest item already chosen. Ties follow a seeded shuffle.
 */
export function pickLibrary(items: LibraryItem[], args: PickArgs): LibraryPick {
  if (args.enabled === false) return { items: [], enabled: false };
  const count = args.count ?? DEFAULT_COUNT;
  const topics = new Set(args.topicTags.map(norm));
  const eligible = items.filter((i) => i.format === '1080x1350' && (args.format === 'carousel' || i.category !== 'carousel-cover'));
  const score = (i: LibraryItem) => i.tags.goodFor.filter((t) => topics.has(norm(t))).length;

  const chosen: LibraryPick['items'] = [];
  const pinned = args.pinned ? items.find((i) => i.id === args.pinned!.itemId) : undefined;
  if (pinned && args.pinned) chosen.push({ item: pinned, closeness: args.pinned.closeness });

  // a stable seeded order makes every tie below deterministic
  let pool = shuffled(eligible.filter((i) => i.id !== pinned?.id), args.seed);
  while (chosen.length < count && pool.length) {
    let best = pool[0]!;
    let bestValue = -Infinity;
    for (const cand of pool) {
      const diversity = chosen.length ? Math.min(...chosen.map((c) => jaccardDistance(cand.tags.style, c.item.tags.style))) : 0;
      const value = score(cand) + 2 * diversity;
      if (value > bestValue) { best = cand; bestValue = value; }
    }
    chosen.push({ item: best, closeness: 'loose' });
    pool = pool.filter((i) => i !== best);
  }
  return { items: chosen, enabled: true };
}
