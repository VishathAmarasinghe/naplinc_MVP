import { blockItemsProblem } from '@vb/blocks';
import { HEADLINE_MAX_WORDS, type Archetype, type Brief, type Concept } from '@vb/schema';

export const CONCEPT_SIMILARITY_MAX = 0.88;
/** A concept's zone shares add up to about the whole page. */
export const STRUCTURE_SUM = [0.9, 1.1] as const;
/** "Three more" brings at least this many archetypes the user has not seen. */
export const MORE_NEW_ARCHETYPES = 2;

export function cosine(a: number[], b: number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i]! * (b[i] ?? 0);
    na += a[i]! ** 2;
    nb += (b[i] ?? 0) ** 2;
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

export type ConceptRules = {
  brief?: Pick<Brief, 'items' | 'contentShape'>;
  format: 'single' | 'carousel';
  /** Concepts the user has already seen ("three more"). */
  earlier?: Concept[];
  /** Archetypes these inputs can use (a chart needs approved numbers, photo-led needs a photo). */
  usable?: readonly Archetype[];
};

const ITEM_SHAPES = new Set<Brief['contentShape']>(['list', 'steps', 'framework']);
const STOPWORDS = new Set('a an the of to in on at for from by with and or but is are was were be it its this that these those as than then so your you our we my i not no do dont every each before after'.split(' '));
/** A word's first letters, so "sleep", "sleeping" and "sleeps" match. */
const stem = (w: string) => w.slice(0, 5);
const stems = (t: string) => new Set(t.toLowerCase().replace(/['\u2019]/g, '').split(/[^\p{L}\p{N}]+/u).filter((w) => w && !STOPWORDS.has(w)).map(stem));
/** A page message may shorten an item ("No screens 1 hour before bed" → "Screens off before bed"). */
const ITEM_MATCH_MIN = 0.4;

/** The brief items no page message speaks of. */
export function uncoveredItems(items: string[], messages: string[]): string[] {
  const pages = messages.map(stems);
  return items.filter((item) => {
    const want = [...stems(item)];
    if (!want.length) return false;
    return !pages.some((p) => want.filter((w) => p.has(w)).length / want.length >= ITEM_MATCH_MIN);
  });
}

const words = (t: string) => t.trim().split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
const sumShares = (c: Concept) => c.structure.reduce((t, z) => t + z.share, 0);
const sharesOff = (c: Concept) => sumShares(c) < STRUCTURE_SUM[0] - 1e-9 || sumShares(c) > STRUCTURE_SUM[1] + 1e-9;
const blockProblem = (c: Concept, r: ConceptRules) =>
  (c.approach === 'block' && c.block ? blockItemsProblem(c.block, r.brief?.items ?? [], { count: r.format === 'single' }) : null);

/** The hard rules (SYSTEM-CHANGES §8), one line per broken one; empty when the three concepts may go on to design. */
export function conceptProblems(concepts: Concept[], r: ConceptRules): string[] {
  const out: string[] = [];
  if (new Set(concepts.map((c) => c.strategy)).size !== concepts.length) out.push('strategies must differ');
  if (new Set(concepts.map((c) => c.archetype)).size !== concepts.length) out.push('archetypes must differ');
  const seen = new Set((r.earlier ?? []).map((c) => c.archetype));
  if (seen.size) {
    const unseen = r.usable ? r.usable.filter((a) => !seen.has(a)) : null;
    const want = unseen ? Math.min(MORE_NEW_ARCHETYPES, unseen.length) : MORE_NEW_ARCHETYPES;
    const fresh = new Set(concepts.map((c) => c.archetype).filter((a) => !seen.has(a))).size;
    if (fresh < want) out.push(`at least ${want} concepts need an archetype not shown before (shown: ${[...seen].join(', ')}${unseen ? `; still free: ${unseen.join(', ')}` : ''})`);
  }
  const items = r.brief?.items ?? [];
  for (const c of concepts) {
    if (sharesOff(c)) out.push(`${c.id}: structure shares add up to ${sumShares(c).toFixed(2)}; they must add up to about 1.0 (${STRUCTURE_SUM[0]}-${STRUCTURE_SUM[1]})`);
    if (words(c.headline) > HEADLINE_MAX_WORDS) out.push(`${c.id}: the headline has ${words(c.headline)} words; at most ${HEADLINE_MAX_WORDS}`);
    if (items.length && r.format === 'single' && r.brief && ITEM_SHAPES.has(r.brief.contentShape) && !c.itemTreatment) {
      out.push(`${c.id}: itemTreatment is missing; say how each of the ${items.length} items looks, every item stays on the page`);
    }
    if (items.length && r.format === 'carousel' && c.pages) {
      const missing = uncoveredItems(items, c.pages.map((p) => p.message));
      if (missing.length) out.push(`${c.id}: the page plan leaves out brief items: ${missing.map((x) => `"${x}"`).join(', ')}`);
    }
    const block = blockProblem(c, r);
    if (block) out.push(`${c.id}: ${block}; use a block that fits or approach free`);
  }
  return out;
}

/**
 * What code can put right when a second answer still breaks a rule: shares scaled to add up to 1, and a concept whose
 * block cannot hold the items drawn freely instead. The rest is accepted as it is.
 */
export function settleConcepts(concepts: Concept[], r: ConceptRules): Concept[] {
  return concepts.map((c) => {
    let next = c;
    const sum = sumShares(c);
    if (sharesOff(c) && sum > 0) next = { ...next, structure: c.structure.map((z) => ({ ...z, share: Math.round((z.share / sum) * 100) / 100 })) };
    if (blockProblem(c, r)) {
      const { block: _block, ...free } = next;
      next = { ...free, approach: 'free' };
    }
    return next;
  });
}

/** The hard rules, then the second guard: no two concepts may read alike (cosine of idea + headline below 0.88). */
export async function conceptsDiffer(concepts: Concept[], embed: (t: string[]) => Promise<number[][]>, rules: ConceptRules = { format: 'single' }): Promise<{ ok: boolean; reason: string | null }> {
  const broken = conceptProblems(concepts, rules);
  if (broken.length) return { ok: false, reason: broken.join('; ') };
  const vectors = await embed(concepts.map((c) => `${c.idea} ${c.headline}`));
  for (let i = 0; i < concepts.length; i++) {
    for (let j = i + 1; j < concepts.length; j++) {
      const sim = cosine(vectors[i]!, vectors[j]!);
      if (sim >= CONCEPT_SIMILARITY_MAX) {
        return { ok: false, reason: `concepts ${concepts[i]!.id} and ${concepts[j]!.id} are too similar (${sim.toFixed(2)}); make ${concepts[j]!.id} a different idea` };
      }
    }
  }
  return { ok: true, reason: null };
}
