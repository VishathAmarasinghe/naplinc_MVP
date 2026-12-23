import { parseNumbers, sameNumber, type NumberLike } from '@vb/checks';
import type { Fact, FactsLlm, Source } from '@vb/schema';
import type { DroppedFact, FactConflict } from '../graph/types.ts';

const MAX_CLAIM = 200;
const MAX_QUOTE = 300;

/** Whitespace collapsed and curly quotes made straight, so a quote matches its paragraph however it was typed. */
export function normaliseText(t: string): string {
  return t.replace(/[\u2018\u2019\u201A\u2032]/g, "'").replace(/[\u201C\u201D\u201E\u2033]/g, '"').replace(/\s+/g, ' ').trim();
}
/** A plain year: when something was measured, which a page often says in its title or its date and not beside the number. */
export const isYear = (n: NumberLike): boolean => !n.unit && /^(?:19|20)\d\d$/.test(n.raw);
const yearOf = (n: NumberLike, s: Source): boolean => isYear(n) && [s.title, s.publishedAt, s.url, ...s.paragraphs.map((p) => p.text)].some((t) => new RegExp(`(?<!\\d)${n.raw}(?!\\d)`).test(t ?? ''));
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

/** Whose word counts more when sources disagree: the user's own, then the links and files they gave, then the web. */
export const trustOf = (s: Pick<Source, 'kind'> | undefined): number => (!s || s.kind === 'web' ? 2 : s.kind === 'link' || s.kind === 'file' ? 1 : 0);
/** Research brings many facts about one topic, so sharing two words says little there: most of the shorter claim must match. */
const WEB_SHARED_MIN = 0.6;

/** Two facts state different numbers for the same thing: a shared unit with no matching value, and ≥2 shared words. */
function numbersConflict(a: Fact, b: Fact, web: boolean): boolean {
  const pairs = a.numbers.flatMap((x) => b.numbers.filter((y) => unitKey(x) && unitKey(x) === unitKey(y)).map((y) => [x, y] as const));
  if (!pairs.length) return false;
  if (pairs.some(([x, y]) => sameNumber(x, y) || sameNumber(y, x))) return false;
  const wa = words(a.claim);
  const wb = words(b.claim);
  const shared = [...wb].filter((w) => wa.has(w)).length;
  return shared >= 2 && (!web || shared / Math.min(wa.size, wb.size) >= WEB_SHARED_MIN);
}

/**
 * Keep only facts whose quote is in its paragraph and whose numbers are in the quote (a year may stand elsewhere in the source); ids f1… in order.
 * Model conflicts are mapped to ids, code adds number conflicts between sources; the fact from the most trusted
 * source is preferred (then an original one, then the model's choice, then the first) and the others are not approved.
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
    const source = sources.find((s) => s.id === f.sourceId);
    const para = source?.paragraphs.find((p) => p.id === f.paragraphId);
    const quote = stripOuterQuotes(normaliseText(f.quote));
    const claim = normaliseText(f.claim);
    if (!claim) return dropped.push({ claim: f.claim, reason: 'empty claim' });
    if (!quote || !source || !para || !normaliseText(para.text).includes(quote)) return dropped.push({ claim, reason: 'quote not found in the source' });
    if (claim.length > MAX_CLAIM) return dropped.push({ claim, reason: 'claim too long' });
    if (quote.length > MAX_QUOTE) return dropped.push({ claim, reason: 'quote too long' });
    const numbers = parseNumbers(quote);
    if (!parseNumbers(claim).every((c) => numbers.some((q) => sameNumber(c, q)) || yearOf(c, source))) return dropped.push({ claim, reason: 'number not in the quote' });
    const same = known.find((k) => k.claim === claim && k.quote === quote && k.sourceId === f.sourceId);
    if (same) return idByIndex.set(index, same.id);
    const id = `f${lastId + facts.length - known.length + 1}`;
    idByIndex.set(index, id);
    facts.push({ id, claim, quote, sourceId: f.sourceId, paragraphId: f.paragraphId, numbers, approved: true });
  });

  const roleOf = (sourceId: string) => llm.sourceRoles.find((r) => r.sourceId === sourceId)?.role
    ?? sources.find((s) => s.id === sourceId)?.role ?? 'unknown';
  const byId = new Map(facts.map((f) => [f.id, f]));
  const kindOf = (factId: string) => sources.find((s) => s.id === byId.get(factId)!.sourceId);
  const preferred = (all: string[], modelChoice: string | undefined) => {
    const best = Math.min(...all.map((id) => trustOf(kindOf(id))));
    const ids = all.filter((id) => trustOf(kindOf(id)) === best);
    return ids.find((id) => roleOf(byId.get(id)!.sourceId) === 'original') ?? (modelChoice && ids.includes(modelChoice) ? modelChoice : ids[0]!);
  };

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
      if (a.sourceId === b.sourceId || seen.has(key([a.id, b.id])) || !numbersConflict(a, b, [a, b].some((f) => kindOf(f.id)?.kind === 'web'))) continue;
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

export type Settled = { factIds: string[]; keep: string | null; reason: string };

/**
 * The content agent's decision about facts that disagree: one of them is used, or they are about different things and all
 * may be. It never puts a page above the user's own words. Returns what changed, and why a decision was refused.
 */
export function settleConflicts(facts: Fact[], conflicts: FactConflict[], sources: Source[], decisions: Settled[]): { facts: Fact[]; conflicts: FactConflict[]; refused: string[] } {
  const next = new Map(facts.map((f) => [f.id, { ...f }]));
  let open = conflicts;
  const refused: string[] = [];
  const trust = (id: string) => trustOf(sources.find((s) => s.id === next.get(id)!.sourceId));
  for (const d of decisions) {
    const ids = [...new Set(d.factIds.map((x) => x.replace(/[[\]\s]/g, '')))].filter((x) => next.has(x));
    const keep = d.keep?.replace(/[[\]\s]/g, '') ?? null;
    const about = open.filter((c) => c.factIds.every((x) => ids.includes(x)));
    if (ids.length < 2 || !about.length) { refused.push(`${d.factIds.join(' and ') || 'No facts'}: no saved conflict is about these.`); continue; }
    if (keep !== null && !ids.includes(keep)) { refused.push(`${ids.join(' and ')}: "${keep}" is not one of them.`); continue; }
    if (!d.reason.trim()) { refused.push(`${ids.join(' and ')}: say why.`); continue; }
    if (keep !== null && ids.some((x) => trust(x) === 0) && trust(keep) > 0) { refused.push(`${ids.join(' and ')}: the user said it themselves, and a page does not overrule them.`); continue; }
    for (const id of ids) {
      const f = next.get(id)!;
      const against = keep === null ? (f.conflictsWith ?? []).filter((x) => !ids.includes(x)) : id === keep ? [] : [...new Set([...(f.conflictsWith ?? []), keep])];
      f.approved = !against.length;
      if (against.length) f.conflictsWith = against; else delete f.conflictsWith;
    }
    const note = `${keep === null ? 'All used: they are about different things.' : `${keep} is used.`} ${d.reason.trim()}`;
    open = open.map((c) => (about.includes(c) ? { ...c, note, ...(keep && c.factIds.includes(keep) ? { preferredFactId: keep } : {}) } : c));
  }
  return { facts: [...next.values()], conflicts: open, refused };
}
