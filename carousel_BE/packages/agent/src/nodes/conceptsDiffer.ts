import { blockItemsProblem } from '@vb/blocks';
import { HEADLINE_MAX_WORDS, type Brief, type CompositionFamily, type Concept } from '@vb/schema';

export const CONCEPT_SIMILARITY_MAX = 0.88;
/** "Three more" brings at least this many families the user has not seen. */
export const MORE_NEW_FAMILIES = 2;
/** Families that are one box per item: at least one concept of a set must use another (vb4 P2.1). */
const GENERIC_FAMILIES = new Set<CompositionFamily>(['grid', 'stacked-rows']);
/** This many identical boxes in a row make a wireframe "one box per item". */
const STACKED_BOXES_MIN = 3;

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
  /** Families these inputs can use (hero-number needs an approved number, image-led a generated image). */
  usable?: readonly CompositionFamily[];
  /** The brand's theme names (brand.json); a direction must pick one of them. */
  themes?: readonly string[];
  /** The theme an unknown one is settled to. */
  defaultTheme?: string;
  /** Pictures this run can still make (vb4 P3.3); 0 or missing: `material: image` and the image-led family are not allowed. */
  images?: number;
  /** Why there are none, for the message, when it is not that the run cannot make them. */
  noImage?: string;
};

/** A wireframe line reduced to its box structure: words and the space between them gone, so only borders remain. */
const skeleton = (line: string) => line.replace(/[^+\-|=_#\[\]│─┌┐└┘├┤┬┴┼╭╮╰╯\s]/g, ' ').replace(/\s+/g, ' ').trimEnd();
const HORIZONTAL = /[-─=_]{3,}/;

/**
 * Whether an ASCII wireframe stacks identical boxes, one per item: a group of 1–4 lines with a horizontal border,
 * repeated at least three times in a row with exactly the same borders (words ignored). Boxes side by side, a plain
 * list, or boxes of different sizes do not count.
 */
export function stacksIdenticalBoxes(wireframe: string): boolean {
  const lines = wireframe.split('\n').map(skeleton).filter((l) => l.trim() !== '');
  for (let period = 1; period <= 4; period++) {
    for (let start = 0; start + period * STACKED_BOXES_MIN <= lines.length; start++) {
      const group = lines.slice(start, start + period);
      if (!group.some((l) => HORIZONTAL.test(l))) continue;
      let repeats = 1;
      while (start + (repeats + 1) * period <= lines.length && lines.slice(start + repeats * period, start + (repeats + 1) * period).every((l, i) => l === group[i])) repeats++;
      // Shared borders: "+--+ | a | +--+ | b | +--+" repeats (border, row) and ends on a border.
      if (repeats >= STACKED_BOXES_MIN) return true;
    }
  }
  return false;
}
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
/** The concept's composition family; a v3 concept file has its archetype instead. */
export const familyOf = (c: Pick<Concept, 'direction' | 'archetype'>): string | undefined => c.direction?.family ?? c.archetype;
const unknownTheme = (c: Concept, r: ConceptRules) => !!c.direction && !!r.themes?.length && !r.themes.includes(c.direction.theme);
const isImage = (c: Concept) => c.direction?.material === 'image';
const imageWithout = (c: Concept, r: ConceptRules) => isImage(c) && !r.images;
/** An image-led page without a picture: none can be made, or the concept uses another material. */
const ledWithout = (c: Concept, r: ConceptRules) => c.direction?.family === 'image-led' && (!r.images || !isImage(c));
/** What an image concept becomes when it cannot have a picture: icons, and a family whose shape does not need one. */
const IMAGE_FREE_FAMILIES: readonly CompositionFamily[] = ['annotated-object', 'diagram', 'editorial', 'type-poster', 'split'];
const blockProblem = (c: Concept, r: ConceptRules) =>
  (c.approach === 'block' && c.block ? blockItemsProblem(c.block, r.brief?.items ?? [], { count: r.format === 'single' }) : null);

/** The hard rules (SYSTEM-CHANGES §8, vb4 P2.1), one line per broken one; empty when the concepts may go on to design. */
export function conceptProblems(concepts: Concept[], r: ConceptRules): string[] {
  const out: string[] = [];
  if (new Set(concepts.map((c) => c.strategy)).size !== concepts.length) out.push('strategies must differ');
  const families = concepts.map(familyOf);
  const twin = families.findIndex((f, i) => f !== undefined && families.indexOf(f) !== i);
  if (twin >= 0) out.push(`families must differ (${concepts[families.indexOf(families[twin])]!.id} and ${concepts[twin]!.id} are both ${families[twin]})`);
  const directed = concepts.filter((c) => c.direction);
  const themes = new Set(directed.map((c) => c.direction!.theme));
  if (directed.length > 1 && themes.size < 2) out.push(`use at least two different themes (every concept is "${[...themes][0]}")`);
  if (directed.length && directed.every((c) => GENERIC_FAMILIES.has(c.direction!.family))) out.push('at least one concept needs a family other than grid or stacked-rows');
  if (directed.length > 1 && directed.every((c) => stacksIdenticalBoxes(c.direction!.wireframe))) {
    out.push('every wireframe stacks one identical box per item: at least one concept needs another structure');
  }
  const pictures = concepts.filter(isImage);
  if (r.images && pictures.length > r.images) out.push(`at most ${r.images} concept${r.images === 1 ? '' : 's'} may use material "image" (${pictures.map((c) => c.id).join(', ')} do)`);
  const seen = new Set((r.earlier ?? []).map(familyOf).filter((f): f is string => !!f));
  if (seen.size) {
    const unseen = r.usable ? r.usable.filter((f) => !seen.has(f)) : null;
    const want = unseen ? Math.min(MORE_NEW_FAMILIES, unseen.length) : MORE_NEW_FAMILIES;
    const fresh = new Set(families.filter((f): f is string => !!f && !seen.has(f))).size;
    if (fresh < want) out.push(`at least ${want} concepts need a family not shown before (shown: ${[...seen].join(', ')}${unseen ? `; still free: ${unseen.join(', ')}` : ''})`);
  }
  const items = r.brief?.items ?? [];
  for (const c of concepts) {
    if (!c.direction) out.push(`${c.id}: the direction is missing`);
    if (unknownTheme(c, r)) out.push(`${c.id}: theme "${c.direction!.theme}" is not one of ${r.themes!.join(', ')}`);
    if (imageWithout(c, r)) out.push(`${c.id}: material "image" is not available in this run (${r.noImage ?? 'no image generation'}); use type, icons, diagram or number`);
    else if (ledWithout(c, r)) out.push(`${c.id}: family "image-led" needs material "image"${r.images ? '' : `, which it cannot have (${r.noImage ?? 'no image generation'})`}`);
    else if (isImage(c) && !c.direction!.imageBrief) out.push(`${c.id}: material "image" needs an imageBrief: what the picture shows`);
    if (words(c.headline) > HEADLINE_MAX_WORDS) out.push(`${c.id}: the headline has ${words(c.headline)} words; at most ${HEADLINE_MAX_WORDS}`);
    if (items.length && r.format === 'carousel' && c.pages) {
      const missing = uncoveredItems(items, c.pages.slice(1).map((p) => p.message));
      if (missing.length) out.push(`${c.id}: the page plan leaves out brief items: ${missing.map((x) => `"${x}"`).join(', ')}`);
    }
    const block = blockProblem(c, r);
    if (block) out.push(`${c.id}: ${block}; use a block that fits or approach free`);
  }
  return out;
}

/**
 * What code can put right when a second answer still breaks a rule: a concept whose block cannot hold the items is
 * drawn freely, an unknown theme becomes the default one, and an image direction that cannot have a picture (none left, or no brief)
 * uses icons and, when it was image-led, a family nobody else has.
 * The rest is accepted as it is.
 */
export function settleConcepts(concepts: Concept[], r: ConceptRules): Concept[] {
  let pictures = r.images ?? 0;
  const taken = new Set([...concepts, ...(r.earlier ?? [])].map(familyOf));
  return concepts.map((c) => {
    let next = c;
    if (unknownTheme(c, r) && r.defaultTheme) next = { ...next, direction: { ...next.direction!, theme: r.defaultTheme } };
    const picture = isImage(c) && !!c.direction!.imageBrief && pictures > 0;
    if (picture) pictures--;
    else if (isImage(c)) next = { ...next, direction: { ...next.direction!, material: 'icons', imageBrief: null } };
    if (!picture && c.direction?.family === 'image-led') {
      const family = IMAGE_FREE_FAMILIES.find((f) => !taken.has(f)) ?? 'editorial';
      taken.add(family);
      next = { ...next, direction: { ...next.direction!, family } };
    }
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
