import { parseNumbers, sameNumber, type NumberLike } from '@vb/checks';
import type { Fact, FactsLlm, Source } from '@vb/schema';
import type { DroppedFact, FactConflict } from '../graph/types.ts';

const MAX_CLAIM = 200;
const MAX_QUOTE = 300;

/** Whitespace collapsed and curly quotes made straight, so a quote matches its paragraph however it was typed. */
export function normaliseText(t: string): string {
  return t.replace(/[\u2018\u2019\u201A\u2032]/g, "'").replace(/[\u201C\u201D\u201E\u2033]/g, '"').replace(/\s+/g, ' ').trim();
}
const stripOuterQuotes = (t: string) => t.replace(/^["']+|["']+$/g, '').trim();

const STOPWORDS = new Set(('a an the of to in on at for from by with and or but is are was were be been it its this that these those as ' +
  'than then so de la el en y que los las un una del por con se su sus le les des et du il they their our we you your has have had ' +
  'more less most about over under after before up down per into out not no').split(' '));
const words = (t: string) => new Set(normaliseText(t).toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(' ').filter((w) => w && !STOPWORDS.has(w) && !/^\d/.test(w)));

const unitKey = (n: NumberLike) => {
  if (!n.unit) return '';
  if (['ms', 's', 'min', 'h', 'd', 'wk', 'mo', 'yr'].includes(n.unit)) return 'time';
  if (['KB', 'MB', 'GB', 'TB'].includes(n.unit)) return 'data';
  return n.unit;
};

/** Two facts state different numbers for the same thing: a shared unit with no matching value, and ≥2 shared words. */
function numbersConflict(a: Fact, b: Fact): boolean {
  const pairs = a.numbers.flatMap((x) => b.numbers.filter((y) => unitKey(x) && unitKey(x) === unitKey(y)).map((y) => [x, y] as const));
  if (!pairs.length) return false;
  if (pairs.some(([x, y]) => sameNumber(x, y) || sameNumber(y, x))) return false;
  const wa = words(a.claim);
  let shared = 0;
  for (const w of words(b.claim)) if (wa.has(w)) shared++;
  return shared >= 2;
}

/**
 * Keep only facts whose quote is in its paragraph and whose numbers are in the quote; ids f1… in order.
 * Model conflicts are mapped to ids, code adds number conflicts between sources; the fact from the original source
 * (else the model's choice, else the first) is preferred and the others are not approved.
 *
 * `known`: facts saved earlier. They come back first with their ids, the new ones continue the numbering, and a new fact
 * that repeats a known one keeps that one's id. `conflicts` holds the new ones only.
 */
export function verifyFacts(llm: FactsLlm, sources: Source[], known: Fact[] = []): { facts: Fact[]; dropped: DroppedFact[]; conflicts: FactConflict[] } {
  const facts: Fact[] = known.map((f) => ({ ...f }));
  const lastId = Math.max(0, ...known.map((f) => Number(/^f(\d+)$/.exec(f.id)?.[1] ?? 0)));
  const dropped: DroppedFact[] = [];
  const idByIndex = new Map<number, string>();
  llm.facts.forEach((raw, index) => {
    // models sometimes copy the prompt's "[p2]" label
    const f = { ...raw, paragraphId: raw.paragraphId.replace(/[[\]\s]/g, ''), sourceId: raw.sourceId.replace(/[[\]\s]/g, '') };
    const para = sources.find((s) => s.id === f.sourceId)?.paragraphs.find((p) => p.id === f.paragraphId);
    const quote = stripOuterQuotes(normaliseText(f.quote));
    const claim = normaliseText(f.claim);
    if (!claim) return dropped.push({ claim: f.claim, reason: 'empty claim' });
    if (!quote || !para || !normaliseText(para.text).includes(quote)) return dropped.push({ claim, reason: 'quote not found in the source' });
    if (claim.length > MAX_CLAIM) return dropped.push({ claim, reason: 'claim too long' });
    if (quote.length > MAX_QUOTE) return dropped.push({ claim, reason: 'quote too long' });
    const numbers = parseNumbers(quote);
    if (!parseNumbers(claim).every((c) => numbers.some((q) => sameNumber(c, q)))) return dropped.push({ claim, reason: 'number not in the quote' });
    const same = known.find((k) => k.claim === claim && k.quote === quote && k.sourceId === f.sourceId);
    if (same) return idByIndex.set(index, same.id);
    const id = `f${lastId + facts.length - known.length + 1}`;
    idByIndex.set(index, id);
    facts.push({ id, claim, quote, sourceId: f.sourceId, paragraphId: f.paragraphId, numbers, approved: true });
  });

  const roleOf = (sourceId: string) => llm.sourceRoles.find((r) => r.sourceId === sourceId)?.role
    ?? sources.find((s) => s.id === sourceId)?.role ?? 'unknown';
  const byId = new Map(facts.map((f) => [f.id, f]));
  const preferred = (ids: string[], modelChoice: string | undefined) =>
    ids.find((id) => roleOf(byId.get(id)!.sourceId) === 'original') ?? (modelChoice && ids.includes(modelChoice) ? modelChoice : ids[0]!);

  const conflicts: FactConflict[] = [];
  const seen = new Set<string>();
  const key = (ids: string[]) => [...ids].sort().join('|');
  for (const c of llm.conflicts) {
    const ids = [...new Set(c.factIndexes.map((i) => idByIndex.get(i)).filter((x): x is string => !!x))];
    if (ids.length < 2) continue;
    conflicts.push({ factIds: ids, note: c.note, preferredFactId: preferred(ids, idByIndex.get(c.preferredIndex)) });
    seen.add(key(ids));
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) seen.add(key([ids[i]!, ids[j]!]));
  }
  for (let i = 0; i < facts.length; i++) {
    for (let j = i + 1; j < facts.length; j++) {
      const a = facts[i]!;
      const b = facts[j]!;
      if (j < known.length) continue; // both known: compared when they were saved
      if (a.sourceId === b.sourceId || seen.has(key([a.id, b.id])) || !numbersConflict(a, b)) continue;
      const note = `Different numbers for the same thing: "${a.claim}" (${a.sourceId}) vs "${b.claim}" (${b.sourceId})`;
      conflicts.push({ factIds: [a.id, b.id], note, preferredFactId: preferred([a.id, b.id], undefined) });
      seen.add(key([a.id, b.id]));
    }
  }
  for (const c of conflicts) {
    for (const id of c.factIds) {
      if (id === c.preferredFactId) continue;
      const f = byId.get(id)!;
      f.approved = false;
      f.conflictsWith = [...new Set([...(f.conflictsWith ?? []), ...c.factIds.filter((x) => x !== id)])];
    }
  }
  return { facts, dropped, conflicts };
}
