import {
  BriefSchema, COPY_LIMITS, HEADLINE_MAX_CHARS, HOOK_MAX_CHARS,
  type Brief, type CopyChange, type CopySheet, type CopyText, type Fact, type Source,
} from '@vb/schema';
import type { RunInput } from '../nodes/ingest.ts';
import { countsUp, numberVerdict, sameWordsVerdict, sourceName, statedNumbers, type Verdict } from '../nodes/claimCheck.ts';
import type { ClaimText } from '../nodes/claimTexts.ts';

/** Words as one list (CopySheet: a slide's, or the whole carousel's): how two versions and a page compare, what the user edits, and the brief they make. */

const CORE_MAX_CHARS = 140;
export const flat = (t: string) => t.replace(/\s+/g, ' ').trim();
export const wordCount = (t: string) => flat(t).split(' ').filter(Boolean).length;
export const fold = (t: string) => flat(t).replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').toLowerCase();

export function tags(raw: string[]): string[] {
  const out = [...new Set(raw.map((t) => t.toLowerCase().replace(/[^a-z0-9 -]+/g, ' ').replace(/\s+/g, ' ').trim()).filter((t) => /^[a-z0-9]/.test(t)))].slice(0, 6);
  return out.length ? out : ['general'];
}

/** The call to action has no id of its own in the words. */
export const CTA_ID = 'callToAction';

type Words = Pick<CopySheet, 'headline' | 'headlineOptions' | 'texts' | 'callToAction' | 'callToActionByUser'>;
export type NamedText = { id: string; text: string; byUser?: true };

export const headlinesOf = (c: Words): CopyText[] => [c.headline, ...c.headlineOptions];
/** Every text that can be on the page, the call to action last. */
export function allTexts(c: Words): NamedText[] {
  const own = [...headlinesOf(c), ...c.texts].map(({ id, text, byUser }) => ({ id, text, ...(byUser ? { byUser } : {}) }));
  return c.callToAction ? [...own, { id: CTA_ID, text: c.callToAction, ...(c.callToActionByUser ? { byUser: true as const } : {}) }] : own;
}

/** Equal for a text whose words, kind and facts did not change: its verdict is kept. */
export const verdictKey = (t: ClaimText): string => JSON.stringify([t.role, t.text, [...t.factIds].sort()]);

/** The verdicts code can give, by text id; the texts it leaves out need the model. */
export function codeVerdicts(texts: ClaimText[], at: { facts: Fact[]; sources: Source[]; pages: number; /** What a count such as "5 mistakes" may count. */ counts: number[] }): Map<string, Verdict> {
  const approved = at.facts.filter((f) => f.approved);
  const ctx = { listed: countsUp(texts), items: 0, counts: at.counts, pages: at.pages, sources: at.sources.flatMap(sourceName).join(' ') };
  return new Map(texts.flatMap((t) => {
    const v = sameWordsVerdict(t, approved) ?? numberVerdict(t, statedNumbers(t, ctx), approved);
    return v ? [[t.partId, v] as const] : [];
  }));
}

/** What differs between two versions, by text id, in the order of the page. */
export function diffCopy(before: Words, after: Words): CopyChange[] {
  const a = new Map(allTexts(before).map((t) => [t.id, t]));
  const b = new Map(allTexts(after).map((t) => [t.id, t]));
  return [...new Set([...b.keys(), ...a.keys()])].flatMap((id) => {
    const [x, y] = [a.get(id), b.get(id)];
    if (x?.text === y?.text) return [];
    return [{ id, before: x?.text ?? null, after: y?.text ?? null, ...(y?.byUser ? { byUser: true as const } : {}) }];
  });
}

export type CopyEdit = { id: string; text: string };

/** Why the user's edits cannot be taken, or null. */
export function editProblem(copy: CopySheet, edits: CopyEdit[]): { error: string; textId: string } | null {
  const heads = new Set([...headlinesOf(copy), ...copy.texts.filter((t) => t.kind === 'title')].map((h) => h.id));
  const known = new Set(allTexts(copy).map((t) => t.id));
  for (const e of edits) {
    if (!known.has(e.id)) return { error: 'unknown_text', textId: e.id };
    if (!e.text.trim()) return { error: 'empty_text', textId: e.id };
    if (flat(e.text).length > (heads.has(e.id) ? HEADLINE_MAX_CHARS : COPY_LIMITS.textChars)) return { error: 'text_too_long', textId: e.id };
  }
  return null;
}

/** The words with the user's edits. Nothing changed: the same version. */
export function applyEdits(copy: CopySheet, edits: CopyEdit[]): CopySheet {
  const to = new Map(edits.map((e) => [e.id, flat(e.text)]));
  const edit = (t: CopyText): CopyText => { const x = to.get(t.id); return x === undefined || x === t.text ? t : { ...t, text: x, byUser: true }; };
  const cta = to.get(CTA_ID);
  const next: CopySheet = {
    ...copy, headline: edit(copy.headline), headlineOptions: copy.headlineOptions.map(edit), texts: copy.texts.map(edit),
    ...(cta !== undefined && cta !== copy.callToAction ? { callToAction: cta, callToActionByUser: true as const } : {}),
  };
  return diffCopy(copy, next).length ? { ...next, version: copy.version + 1 } : copy;
}

const TOKEN = /[$€£]?[\p{L}\p{N}]+(?:[.,:'’/-][\p{L}\p{N}]+)*%?/gu;
const tokens = (t: string): string[] => (fold(t).match(TOKEN) ?? []);
const PAGE_LABEL_WORDS = 3;
/** A piece of an approved text counts as that text from a third of its words. */
const PART_OF_TEXT_MIN = 1 / 3;

export type PageWords = {
  /** Texts on the page that are not approved words. */
  foreign: string[];
  /** Approved texts the page needs and does not show in full. */
  missing: NamedText[];
  /** Small labels the designer added (up to 3 words, no number); shown to the user at the end. */
  added: string[];
};

/**
 * The words of a page against the approved ones (plan A7): each text on the page is part of one approved text, and every
 * required one is there in full, possibly split over several parts. One of the headlines is enough.
 */
export function compareWithPage(c: Words, pageTexts: string[]): PageWords {
  const { approved, foreign, added } = coverage(c, pageTexts);
  const whole = (id: string) => approved.find((a) => a.id === id)!.on.every(Boolean);
  const missing = [
    ...(headlinesOf(c).some((h) => whole(h.id)) ? [] : [{ id: c.headline.id, text: c.headline.text }]),
    ...c.texts.filter((t) => t.required && !whole(t.id)).map(({ id, text }) => ({ id, text })),
    ...(c.callToAction && !whole(CTA_ID) ? [{ id: CTA_ID, text: c.callToAction }] : []),
  ];
  return { foreign, missing, added };
}

/** The ids of the approved texts the page shows in full, in one part or split over several. */
export function shownInFull(c: Words, pageTexts: string[]): Set<string> {
  return new Set(coverage(c, pageTexts).approved.filter((a) => a.words.length && a.on.every(Boolean)).map((a) => a.id));
}

/** Which words of each approved text stand on the page, and the page texts that are no approved words. */
function coverage(c: Words, pageTexts: string[]) {
  const approved = allTexts(c).map((t) => { const words = tokens(t.text); return { ...t, words, on: words.map(() => false) }; });
  const foreign: string[] = [];
  const added: string[] = [];
  for (const raw of pageTexts) {
    const said = tokens(raw);
    if (!said.length) continue; // dots, dashes, arrows
    let found = false;
    for (const a of approved) {
      for (let i = 0; i + said.length <= a.words.length; i++) {
        if (!said.every((w, j) => a.words[i + j] === w)) continue;
        found = true;
        a.on.fill(true, i, i + said.length);
      }
    }
    if (found) continue;
    (said.length <= PAGE_LABEL_WORDS && !/\p{N}/u.test(raw) ? added : foreign).push(flat(raw));
  }
  return { approved, foreign, added };
}

/**
 * The approved text a text of the page comes from: the one it says most of. Null when it is none of them, or only a
 * word or two that many texts could hold.
 */
export function approvedTextOf(c: Words, raw: string): CopyText | null {
  const said = tokens(raw);
  let best: { text: CopyText; share: number } | null = null;
  for (const t of [...headlinesOf(c), ...c.texts]) {
    const words = tokens(t.text);
    const inside = said.length > 0 && words.some((_, i) => said.every((w, j) => words[i + j] === w));
    if (inside && said.length / words.length > (best?.share ?? 0)) best = { text: t, share: said.length / words.length };
  }
  return best && best.share >= PART_OF_TEXT_MIN ? best.text : null;
}

/** The headlines and texts that hold these words, in this order (a piece of a text split over several parts). */
export function textsContaining(c: Words, raw: string): CopyText[] {
  const said = tokens(raw);
  if (!said.length) return [];
  return [...headlinesOf(c), ...c.texts].filter((t) => { const words = tokens(t.text); return words.some((_, i) => said.every((w, j) => words[i + j] === w)); });
}

/** Whether the words stand, in this order, in one of the approved texts or the call to action. */
export function isPartOf(c: Words, raw: string): boolean {
  const said = tokens(raw);
  return said.length > 0 && allTexts(c).some((t) => { const words = tokens(t.text); return words.some((_, i) => said.every((w, j) => words[i + j] === w)); });
}

/** The numbers that carry news: a share, or a value of 10 or more ("61%", "412"); "1 hour" or "3 tips" are left out. */
export function keyNumbers(text: string): Set<string> {
  const out = new Set<string>();
  for (const m of text.matchAll(/(?<![\w.,])(\d+(?:[.,]\d+)?)\s*(%|percent\b)?/gi)) {
    const value = Number(m[1]!.replace(',', '.'));
    if (m[2]) out.add(`${m[1]}%`);
    else if (value >= 10 && !/^(19|20)\d\d$/.test(m[1]!)) out.add(m[1]!);
  }
  return out;
}

const WITH_ITEMS = new Set<Brief['contentShape']>(['list', 'steps', 'comparison', 'framework']);

/** The words as a brief, so the checks and the claim check of today's system work on them unchanged. */
export function briefOf(c: CopySheet, input: RunInput, platform: string): Brief {
  const items = c.texts.filter((t) => t.kind === 'item').map((t) => t.text);
  return BriefSchema.parse({
    platform, audience: c.audience, coreMessage: c.coreMessage.slice(0, CORE_MAX_CHARS), angle: c.angle, tone: c.tone, format: 'carousel',
    contentShape: c.contentShape, items: WITH_ITEMS.has(c.contentShape) && items.length ? items : null,
    hookOptions: headlinesOf(c).filter((h) => h.text.length <= HOOK_MAX_CHARS).map((h) => ({ text: h.text, basis: h.note })),
    mustInclude: c.mustInclude, strategyHints: [], topicTags: tags(c.topicTags),
  } satisfies Brief);
}
