import { parseNumbers, sameNumber } from '@vb/checks';
import type { Source } from '@vb/schema';
import { isYear, normaliseText } from '../nodes/verifyFacts.ts';

/** Finding a quote in a page: a finding counts only when the page itself says it, in the page's own words. */

type Paragraph = Source['paragraphs'][number];
export type Passage = { paragraphId: string; quote: string };

const QUOTE_MAX = 300;
/** A sentence stands for a quote that is not there word for word from this share of its words. */
const NEAR_MIN = 0.6;
const words = (t: string) => new Set(normaliseText(t).toLowerCase().split(/[^\p{L}\p{N}%]+/u).filter((w) => w.length > 2 || /\d/.test(w)));
const sentences = (t: string) => t.split(/(?<=[.!?]["')\]]?)\s+(?=["'(]?[\p{Lu}\p{N}])/u);

/**
 * The place in a page that proves a finding: the quote as it stands there, else the sentence closest to it that holds
 * every number of the claim. The words returned are the page's. Null when the page does not say it.
 */
export function findPassage(paragraphs: Paragraph[], quote: string, claim: string): Passage | null {
  const want = normaliseText(quote).replace(/^["']+|["']+$/g, '').trim();
  if (want && want.length <= QUOTE_MAX) {
    for (const p of paragraphs) {
      const text = normaliseText(p.text);
      const at = text.toLowerCase().indexOf(want.toLowerCase());
      // Lower case can change a text's length in a few alphabets; then the place found is not the place meant.
      if (at >= 0 && text.toLowerCase().length === text.length) return { paragraphId: p.id, quote: text.slice(at, at + want.length) };
    }
  }
  // The year may stand elsewhere on the page: verifyFacts looks for it.
  const numbers = parseNumbers(claim).filter((n) => !isYear(n));
  const asked = words(want || claim);
  if (!asked.size) return null;
  let best: { at: Passage; share: number } | null = null;
  for (const p of paragraphs) {
    for (const s of sentences(normaliseText(p.text))) {
      if (s.length > QUOTE_MAX) continue;
      const here = parseNumbers(s);
      if (!numbers.every((n) => here.some((h) => sameNumber(n, h)))) continue;
      const own = words(s);
      const share = [...asked].filter((w) => own.has(w)).length / asked.size;
      if (share >= NEAR_MIN && share > (best?.share ?? 0)) best = { at: { paragraphId: p.id, quote: s }, share };
    }
  }
  return best?.at ?? null;
}

/** The paragraphs that were used, with one before and one after each, so a quote is never read without what is around it. */
export function around(paragraphs: Paragraph[], used: string[]): Paragraph[] {
  const keep = new Set(used.flatMap((id) => { const i = paragraphs.findIndex((p) => p.id === id); return [i - 1, i, i + 1]; }));
  return paragraphs.filter((_, i) => keep.has(i));
}
