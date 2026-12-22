import {
  BriefSchema, COPY_LIMITS, HEADLINE_MAX_CHARS, HEADLINE_MAX_WORDS, HOOK_MAX_CHARS,
  type Brief, type CopyChange, type CopySheet, type CopyText, type Fact, type Platform, type SaveCopyArgs, type Source,
} from '@vb/schema';
import type { RunInput } from '../nodes/ingest.ts';
import { tags } from '../nodes/brief.ts';
import { countsUp, numberVerdict, sameWordsVerdict, sourceName, statedNumbers, type Verdict } from '../nodes/claimCheck.ts';
import type { ClaimText } from '../nodes/claimTexts.ts';

/** The words of a post (CopySheet): what code checks, how two versions and a page compare, and the brief they make. */

const CORE_MAX_CHARS = 140;
const flat = (t: string) => t.replace(/\s+/g, ' ').trim();
const wordCount = (t: string) => flat(t).split(' ').filter(Boolean).length;
const fold = (t: string) => flat(t).replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').toLowerCase();
const clip = (t: string) => (t.length > 60 ? `${t.slice(0, 59)}…` : t);
const list = (xs: string[]) => xs.map((x) => x.trim()).filter(Boolean);

/** The call to action has no id of its own in the words. */
export const CTA_ID = 'callToAction';

/** Any version of the words: as the agent sent them or as saved. */
type Words = Pick<SaveCopyArgs, 'callToAction'> & { headline: CopyText; headlineOptions: CopyText[]; texts: CopyText[]; callToActionByUser?: true };
export type NamedText = { id: string; text: string; byUser?: true };

export const headlinesOf = (c: Words): CopyText[] => [c.headline, ...c.headlineOptions];
/** Every text that can be on the page, the call to action last. */
export function allTexts(c: Words): NamedText[] {
  const own = [...headlinesOf(c), ...c.texts].map(({ id, text, byUser }) => ({ id, text, ...(byUser ? { byUser } : {}) }));
  return c.callToAction ? [...own, { id: CTA_ID, text: c.callToAction, ...(c.callToActionByUser ? { byUser: true as const } : {}) }] : own;
}

/** One space between words, ids without stray brackets, an empty call to action as none. */
export function cleanCopy(raw: SaveCopyArgs): SaveCopyArgs {
  const id = (x: string) => x.replace(/[[\]\s]/g, '');
  const ids = (xs: string[]) => [...new Set(xs.map(id).filter(Boolean))];
  const text = (t: SaveCopyArgs['headline']) => ({ ...t, id: id(t.id), text: flat(t.text), factIds: ids(t.factIds), note: flat(t.note) });
  return {
    ...raw,
    audience: flat(raw.audience), coreMessage: flat(raw.coreMessage), angle: flat(raw.angle), tone: flat(raw.tone), priorities: raw.priorities.trim(),
    topicTags: tags(raw.topicTags),
    headline: { ...text(raw.headline), required: true }, headlineOptions: raw.headlineOptions.map(text), texts: raw.texts.map(text),
    groups: raw.groups.map((g) => ({ name: flat(g.name), textIds: ids(g.textIds), note: flat(g.note) })),
    showable: raw.showable.map((s) => ({ what: flat(s.what), labelIds: ids(s.labelIds), factIds: ids(s.factIds), note: flat(s.note) })),
    callToAction: raw.callToAction?.trim() ? flat(raw.callToAction) : null,
    mustInclude: [...new Set(list(raw.mustInclude))],
  };
}

/** Why these words cannot be used at all: ids that clash or point nowhere, texts of the wrong kind or without words. */
export function structureProblems(c: SaveCopyArgs): string[] {
  const out: string[] = [];
  const own = [...headlinesOf(c), ...c.texts];
  const known = new Set<string>();
  for (const t of own) {
    if (!t.id) out.push(`"${clip(t.text)}" has no id.`);
    else if (known.has(t.id) || t.id === CTA_ID) out.push(`The id "${t.id}" is used twice. Every text needs its own.`);
    known.add(t.id);
    if (!t.text) out.push(`${t.id || 'A text'} has no words.`);
  }
  for (const t of headlinesOf(c)) if (t.kind !== 'headline') out.push(`${t.id} is given as a headline but has the kind "${t.kind}".`);
  for (const t of c.texts) if (t.kind === 'headline') out.push(`${t.id} has the kind "headline": put it in headline or headlineOptions.`);
  const lost = (ids: string[]) => ids.filter((x) => !known.has(x));
  for (const g of c.groups) {
    if (!g.textIds.length) out.push(`The group "${g.name}" holds no texts.`);
    for (const x of lost(g.textIds)) out.push(`The group "${g.name}" names the text "${x}", which does not exist.`);
  }
  for (const s of c.showable) for (const x of lost(s.labelIds)) out.push(`showable "${clip(s.what)}" names the text "${x}", which does not exist.`);
  if (!c.audience || !c.coreMessage) out.push('audience and coreMessage need words.');
  return out;
}

/** How many words are certain to be on the page. */
export const requiredWords = (c: Words): number =>
  wordCount(c.headline.text) + c.texts.filter((t) => t.required).reduce((n, t) => n + wordCount(t.text), 0) + wordCount(c.callToAction ?? '');

/** What code can say about the words without a model: limits, facts that are not there, terms and relations. */
export function wordProblems(c: SaveCopyArgs, ctx: { facts: Fact[]; platform: Platform }): string[] {
  const out: string[] = [];
  const facts = new Map(ctx.facts.map((f) => [f.id, f]));
  const usable = (ids: string[], where: string) => {
    for (const x of ids) {
      const f = facts.get(x);
      if (!f) out.push(`${where} names the fact "${x}", which is not saved.`);
      else if (!f.approved) out.push(`${where} uses ${x}, which another fact contradicts (${(f.conflictsWith ?? []).join(', ')}). Use the approved one.`);
    }
  };
  if (c.coreMessage.length > CORE_MAX_CHARS) out.push(`coreMessage has ${c.coreMessage.length} characters; the limit is ${CORE_MAX_CHARS}.`);
  if (c.headlineOptions.length > COPY_LIMITS.headlineOptions) out.push(`At most ${COPY_LIMITS.headlineOptions} headlineOptions.`);
  if (c.texts.length > COPY_LIMITS.texts) out.push(`${c.texts.length} texts are too many for one page; the limit is ${COPY_LIMITS.texts}. Leave out what matters least.`);
  for (const h of headlinesOf(c)) {
    if (wordCount(h.text) > HEADLINE_MAX_WORDS) out.push(`Headline ${h.id} has ${wordCount(h.text)} words; the limit is ${HEADLINE_MAX_WORDS}.`);
    if (h.text.length > HEADLINE_MAX_CHARS) out.push(`Headline ${h.id} has ${h.text.length} characters; the limit is ${HEADLINE_MAX_CHARS}.`);
  }
  for (const t of c.texts) {
    if (t.text.length > COPY_LIMITS.textChars) out.push(`${t.id} has ${t.text.length} characters; the limit is ${COPY_LIMITS.textChars}. Shorten it, or split it into an item and a detail.`);
    if (t.kind === 'label' && wordCount(t.text) > COPY_LIMITS.labelWords) out.push(`Label ${t.id} has ${wordCount(t.text)} words; a label has 1 to ${COPY_LIMITS.labelWords}.`);
  }
  if ((c.callToAction?.length ?? 0) > HOOK_MAX_CHARS) out.push(`callToAction has ${c.callToAction!.length} characters; the limit is ${HOOK_MAX_CHARS}.`);
  const words = requiredWords(c);
  if (ctx.platform.strictWords && words > ctx.platform.maxWords) out.push(`The required texts have ${words} words together; a page on ${ctx.platform.name} holds ${ctx.platform.maxWords}.`);
  const seen = new Map<string, string>();
  for (const t of [c.headline, ...c.texts, ...(c.callToAction ? [{ id: CTA_ID, text: c.callToAction }] : [])]) {
    const twin = seen.get(fold(t.text));
    if (twin) out.push(`${t.id} repeats ${twin} word for word.`);
    else seen.set(fold(t.text), t.id);
  }
  for (const t of [...headlinesOf(c), ...c.texts]) usable(t.factIds, t.id);
  // A number is said once: the page shows the headline large, so the same number again in a text is the same news twice.
  const inEvery = headlinesOf(c).map((h) => keyNumbers(h.text)).reduce((a, b) => new Set([...a].filter((n) => b.has(n))));
  for (const t of c.texts) {
    const twice = [...keyNumbers(t.text)].filter((n) => inEvery.has(n) && t.kind !== 'source');
    if (twice.length) out.push(`${t.id} says ${twice.join(', ')} again, which the headline already says. Say what the headline leaves out (who, where, how it was found) without the number.`);
  }

  // One headline is used, and nobody knows yet which: a term only counts there when every headline has it.
  const sure = fold([...c.texts.filter((t) => t.required).map((t) => t.text), c.callToAction ?? ''].join('\n'));
  for (const term of c.mustInclude) {
    if (sure.includes(fold(term)) || headlinesOf(c).every((h) => fold(h.text).includes(fold(term)))) continue;
    out.push(`"${term}" is in mustInclude, but in no required text exactly as written.`);
  }

  if (!c.showable.length) out.push('showable is empty. The designer cannot draw from sentences alone: say at least one thing that could be shown.');
  const texts = new Map(c.texts.map((t) => [t.id, t]));
  for (const s of c.showable) {
    const where = `showable "${clip(s.what)}"`;
    if (!s.what) out.push('A showable does not say what could be drawn.');
    const labels = s.labelIds.flatMap((x) => { const t = texts.get(x); return t ? [t] : []; });
    for (const t of labels) if (t.kind !== 'example' && wordCount(t.text) > COPY_LIMITS.labelWords) out.push(`${where} uses ${t.id} as a label, but it has ${wordCount(t.text)} words. Add a label of 1 to ${COPY_LIMITS.labelWords} words for it.`);
    usable(s.factIds, where);
    // A panel of sample words shows nothing that could be true or false; every other drawing states a relation.
    const onlyExamples = labels.length > 0 && labels.every((t) => t.kind === 'example');
    if (!s.factIds.length && !onlyExamples) out.push(`${where} has no fact behind it. A drawing states a relation, so it needs one, like a sentence.`);
  }
  return out;
}

/** The words as the claim check sees them. The role is the kind, so a source line and example words get their own rules. */
export function copyClaimTexts(c: Words): ClaimText[] {
  const text = (id: string, role: string, words: string, factIds: string[]): ClaimText => ({ partId: id, pageId: 'words', name: role, role, text: words, factIds, block: false });
  return [
    ...[...headlinesOf(c), ...c.texts].map((t) => text(t.id, t.kind, t.text, t.factIds)),
    ...(c.callToAction ? [text(CTA_ID, 'small', c.callToAction, [])] : []),
  ];
}

/** Equal for a text whose words, kind and facts did not change: its verdict is kept. */
export const verdictKey = (t: ClaimText): string => JSON.stringify([t.role, t.text, [...t.factIds].sort()]);

/** The verdicts code can give, by text id; the texts it leaves out need the model. */
export function codeVerdicts(c: Words, texts: ClaimText[], facts: Fact[], sources: Source[]): Map<string, Verdict> {
  const approved = facts.filter((f) => f.approved);
  const ctx = { listed: countsUp(texts), items: c.texts.filter((t) => t.kind === 'item').length, pages: 1, sources: sources.flatMap(sourceName).join(' ') };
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
  const heads = new Set(headlinesOf(copy).map((h) => h.id));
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

/** The sheet to save: the next version, with the words the user wrote still marked as theirs. */
export function nextCopy(c: SaveCopyArgs, before: CopySheet | null): CopySheet {
  const theirs = new Map((before ? allTexts(before) : []).filter((t) => t.byUser).map((t) => [t.id, t.text]));
  const mark = (t: SaveCopyArgs['headline']): CopyText => (theirs.get(t.id) === t.text ? { ...t, byUser: true } : t);
  return {
    ...c, headline: mark(c.headline), headlineOptions: c.headlineOptions.map(mark), texts: c.texts.map(mark),
    ...(c.callToAction && theirs.get(CTA_ID) === c.callToAction ? { callToActionByUser: true as const } : {}),
    version: (before?.version ?? 0) + 1,
  };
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
    platform, audience: c.audience, coreMessage: c.coreMessage.slice(0, CORE_MAX_CHARS), angle: c.angle, tone: c.tone, format: input.format,
    contentShape: c.contentShape, items: WITH_ITEMS.has(c.contentShape) && items.length ? items : null,
    hookOptions: headlinesOf(c).filter((h) => h.text.length <= HOOK_MAX_CHARS).map((h) => ({ text: h.text, basis: h.note })),
    mustInclude: c.mustInclude, strategyHints: [], topicTags: tags(c.topicTags),
  } satisfies Brief);
}
