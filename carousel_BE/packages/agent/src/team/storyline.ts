import {
  COPY_LIMITS, HEADLINE_MAX_CHARS, HEADLINE_MAX_WORDS, HOOK_MAX_CHARS, MAX_PAGES, MIN_SLIDES, SLIDE_LIMITS, STORYLINE_LIMITS,
  type CopyChange, type CopySheet, type CopyText, type Fact, type Platform, type SaveStorylineArgs, type SlideJob, type Storyline, type StorySlide,
} from '@vb/schema';
import type { ClaimText } from '../nodes/claimTexts.ts';
import { allTexts, applyEdits, CTA_ID, diffCopy, flat, fold, keyNumbers, tags, wordCount, type CopyEdit } from './copy.ts';

/**
 * The words of a carousel, slide by slide (Storyline): how they are saved, what code checks about the story, and the
 * views other parts work on: one slide's words for the designer's page, all of them as one list for cards and comparisons.
 */

/** The id of the post text in the claim check. */
export const POST_ID = 'post';

const clip = (t: string) => (t.length > 60 ? `${t.slice(0, 59)}…` : t);
const list = (xs: string[]) => xs.map((x) => x.trim()).filter(Boolean);

export const coverOf = (s: Storyline): StorySlide => s.slides[0]!;
export const slideName = (s: Pick<Storyline, 'slides'>, id: string) => `Slide ${s.slides.findIndex((x) => x.id === id) + 1}`;

/** Which step a slide is, of how many; null when it is none, or the only one. The slide shows this number. */
export function stepOf(s: Pick<Storyline, 'slides'>, id: string): { n: number; of: number } | null {
  const steps = s.slides.filter((x) => x.job === 'step');
  const n = steps.findIndex((x) => x.id === id) + 1;
  return n && steps.length > 1 ? { n, of: steps.length } : null;
}

/** All the words as one list: the cover's titles as the headline, then every slide in order. */
export function wholeWords(s: Storyline): CopySheet {
  const { promise: _promise, payoff: _payoff, postText: _post, coverOptions, slides, ...rest } = s;
  const [cover, ...others] = slides as [StorySlide, ...StorySlide[]];
  return {
    ...rest, headline: cover.title, headlineOptions: coverOptions,
    texts: [...cover.texts, ...others.flatMap((x) => [x.title, ...x.texts])],
    groups: slides.flatMap((x) => x.groups), showable: slides.flatMap((x) => x.showable),
  };
}

/** The words of one slide, as the designer's page is checked against them. */
export function pageWords(s: Storyline, slideId: string): CopySheet {
  const { promise: _promise, payoff: _payoff, postText: _post, coverOptions, slides, callToAction, callToActionByUser, ...rest } = s;
  const slide = slides.find((x) => x.id === slideId);
  if (!slide) throw new Error(`There is no slide "${slideId}" in the storyline`);
  const cover = slide === slides[0];
  const closing = slide === slides.at(-1);
  const said = fold([slide.title.text, ...slide.texts.map((t) => t.text)].join('\n'));
  return {
    ...rest, coreMessage: slide.message, headline: { ...slide.title, kind: 'headline' }, headlineOptions: cover ? coverOptions : [],
    texts: slide.texts, groups: slide.groups, showable: slide.showable,
    callToAction: closing ? callToAction : null, ...(closing && callToActionByUser ? { callToActionByUser } : {}),
    mustInclude: rest.mustInclude.filter((x) => said.includes(fold(x))),
  };
}

export const diffStoryline = (before: Storyline, after: Storyline): CopyChange[] => diffCopy(wholeWords(before), wholeWords(after));

/** The storyline with the user's edits, by text id. Nothing changed: the same version. */
export function editStoryline(s: Storyline, edits: CopyEdit[]): Storyline {
  const next = applyEdits(wholeWords(s), edits);
  if (next.version === s.version) return s;
  const by = new Map([next.headline, ...next.headlineOptions, ...next.texts].map((t) => [t.id, t]));
  const now = (t: CopyText) => by.get(t.id) ?? t;
  return {
    ...s, coverOptions: s.coverOptions.map(now), slides: s.slides.map((x) => ({ ...x, title: now(x.title), texts: x.texts.map(now) })),
    callToAction: next.callToAction, ...(next.callToActionByUser ? { callToActionByUser: true as const } : {}), version: next.version,
  };
}

/** What the agent sent as a storyline: tidied, the next version, with the words the user wrote still marked as theirs. */
export function nextStoryline(raw: SaveStorylineArgs, before: Storyline | null): Storyline {
  const theirs = new Map((before ? allTexts(wholeWords(before)) : []).filter((t) => t.byUser).map((t) => [t.id, t.text]));
  const id = (x: string) => x.replace(/[[\]\s]/g, '');
  const ids = (xs: string[]) => [...new Set(xs.map(id).filter(Boolean))];
  const text = (t: { id: string; text: string; factIds: string[]; note: string }, kind: CopyText['kind'], required: boolean): CopyText => {
    const out = { id: id(t.id), text: flat(t.text), kind, required, factIds: ids(t.factIds), note: flat(t.note) };
    return theirs.get(out.id) === out.text ? { ...out, byUser: true } : out;
  };
  const callToAction = raw.callToAction?.trim() ? flat(raw.callToAction) : null;
  return {
    audience: flat(raw.audience), coreMessage: flat(raw.coreMessage), angle: flat(raw.angle), tone: flat(raw.tone), contentShape: raw.contentShape,
    topicTags: tags(raw.topicTags), promise: flat(raw.promise), payoff: flat(raw.payoff), priorities: raw.priorities.trim(), postText: raw.postText.trim(),
    mustInclude: [...new Set(list(raw.mustInclude))],
    callToAction, ...(callToAction && theirs.get(CTA_ID) === callToAction ? { callToActionByUser: true as const } : {}),
    coverOptions: raw.coverOptions.map((t) => text(t, 'headline', false)),
    slides: raw.slides.map((x, i) => ({
      id: id(x.id), job: x.job, message: flat(x.message), note: flat(x.note),
      title: text(x.title, i ? 'title' : 'headline', true),
      texts: x.texts.map((t) => text(t, t.kind, t.required)),
      groups: x.groups.map((g) => ({ name: flat(g.name), textIds: ids(g.textIds), note: flat(g.note) })),
      showable: x.showable.map((s) => ({ what: flat(s.what), labelIds: ids(s.labelIds), factIds: ids(s.factIds), note: flat(s.note) })),
    })),
    version: (before?.version ?? 0) + 1,
  };
}

/** Why this storyline cannot be used at all: no cover or closing, ids that clash or point nowhere, texts without words. */
export function structureProblems(s: Storyline, slides?: number): string[] {
  const out: string[] = [];
  const n = s.slides.length;
  if (slides && n !== slides) out.push(`The user asked for ${slides} slides; there are ${n}.`);
  else if (n < MIN_SLIDES || n > MAX_PAGES) out.push(`${n} slides; a carousel has ${MIN_SLIDES} to ${MAX_PAGES}.`);
  s.slides.forEach((x, i) => {
    const want: SlideJob | null = i === 0 ? 'cover' : i === n - 1 ? 'closing' : null;
    if (want && x.job !== want) out.push(`Slide ${i + 1} has the job "${x.job}": the ${i ? 'last' : 'first'} slide is the ${want}.`);
    if (!want && (x.job === 'cover' || x.job === 'closing')) out.push(`Slide ${i + 1} has the job "${x.job}": only the ${x.job === 'cover' ? 'first' : 'last'} slide has it.`);
  });
  const slideIds = s.slides.map((x) => x.id);
  slideIds.forEach((x, i) => { if (!x || slideIds.indexOf(x) !== i) out.push(`Slide ${i + 1} needs an id of its own (it has "${x}").`); });

  const known = new Set<string>();
  const check = (t: CopyText, where: string) => {
    if (!t.id) out.push(`${where}: "${clip(t.text)}" has no id.`);
    else if (known.has(t.id) || t.id === CTA_ID) out.push(`The id "${t.id}" is used twice. Every text of the carousel needs its own.`);
    known.add(t.id);
    if (!t.text) out.push(`${where}: ${t.id || 'a text'} has no words.`);
  };
  s.slides.forEach((x, i) => [x.title, ...x.texts].forEach((t) => check(t, `Slide ${i + 1}`)));
  s.coverOptions.forEach((t) => check(t, 'coverOptions'));
  s.slides.forEach((x, i) => {
    const own = new Set([x.title, ...x.texts].map((t) => t.id));
    for (const g of x.groups) {
      if (!g.textIds.length) out.push(`Slide ${i + 1}: the group "${g.name}" holds no texts.`);
      for (const t of g.textIds) if (!own.has(t)) out.push(`Slide ${i + 1}: the group "${g.name}" names the text "${t}", which is not on this slide.`);
    }
    for (const v of x.showable) for (const t of v.labelIds) if (!own.has(t)) out.push(`Slide ${i + 1}: showable "${clip(v.what)}" names the text "${t}", which is not on this slide.`);
  });
  for (const k of ['audience', 'coreMessage', 'promise', 'payoff'] as const) if (!s[k]) out.push(`${k} needs words.`);
  return out;
}

/** What changed about the slides themselves, when only their words may change. */
export function sameSlidesProblems(before: Storyline, after: Storyline): string[] {
  const shape = (s: Storyline) => s.slides.map((x) => `${x.id} (${x.job})`).join(', ');
  return shape(before) === shape(after) ? [] : [`The slides are being drawn: keep their number, order, ids and jobs as they are (${shape(before)}). Change only words.`];
}

const STOPWORDS = new Set('a an the of to in on at for from by with and or but is are was were be it its this that these those as than then so your you our we my i do does every each how why what'.split(' '));
/** The first letters of a text's content words, so "sleep", "sleeping" and "sleeps" meet. */
const stems = (t: string) => new Set(fold(t).replace(/'/g, '').split(/[^\p{L}\p{N}]+/u).filter((w) => w && !STOPWORDS.has(w)).map((w) => w.slice(0, 5)));
const ALIKE_MIN = 0.75;
/** Whether two lines say the same: most content words of the shorter one are in the other. One shared word is not enough. */
export function alike(a: string, b: string): boolean {
  if (fold(a) === fold(b)) return true;
  const [x, y] = [stems(a), stems(b)];
  const shared = [...x].filter((w) => y.has(w)).length;
  return shared >= 2 && shared / Math.min(x.size, y.size) >= ALIKE_MIN;
}

/** Words that are certain to be on the slide: its title, the required texts and, on the closing, the call to action. */
export const slideWords = (s: Storyline, x: StorySlide): number =>
  [x.title, ...x.texts.filter((t) => t.required)].reduce((n, t) => n + wordCount(t.text), 0) + (x === s.slides.at(-1) ? wordCount(s.callToAction ?? '') : 0);

/** The word limit of a slide: its job's, or the platform's where that is a hard, smaller one. */
export const wordLimit = (job: SlideJob, p: Platform): number => (p.strictWords ? Math.min(SLIDE_LIMITS[job].words, p.maxWords) : SLIDE_LIMITS[job].words);

const REPEATS_FINE = new Set<CopyText['kind']>(['label', 'example', 'source', 'small']);

/** What code can say about the story without a model: its limits, repeats, a cover that gives the answers away, and facts that are not there. */
export function storyProblems(s: Storyline, ctx: { facts: Fact[]; platform: Platform }): string[] {
  const out: string[] = [];
  const facts = new Map(ctx.facts.map((f) => [f.id, f]));
  const usable = (ids: string[], where: string) => {
    for (const x of ids) {
      const f = facts.get(x);
      if (!f) out.push(`${where} names the fact "${x}", which is not saved.`);
      else if (!f.approved) out.push(`${where} uses ${x}, which another fact contradicts (${(f.conflictsWith ?? []).join(', ')}). Use the approved one.`);
    }
  };
  const max = STORYLINE_LIMITS.lineChars;
  if (s.coreMessage.length > max) out.push(`coreMessage has ${s.coreMessage.length} characters; the limit is ${max}.`);
  if (s.coverOptions.length > STORYLINE_LIMITS.coverOptions) out.push(`At most ${STORYLINE_LIMITS.coverOptions} coverOptions.`);
  if ((s.callToAction?.length ?? 0) > HOOK_MAX_CHARS) out.push(`callToAction has ${s.callToAction!.length} characters; the limit is ${HOOK_MAX_CHARS}.`);
  if (s.postText === '') out.push('postText is empty: the carousel is posted with a text.');
  if ((s.postText?.length ?? 0) > STORYLINE_LIMITS.postChars) out.push(`postText has ${s.postText!.length} characters; the limit is ${STORYLINE_LIMITS.postChars}.`);
  const titleLength = (t: CopyText) => {
    if (wordCount(t.text) > HEADLINE_MAX_WORDS) out.push(`Title ${t.id} has ${wordCount(t.text)} words; the limit is ${HEADLINE_MAX_WORDS}.`);
    if (t.text.length > HEADLINE_MAX_CHARS) out.push(`Title ${t.id} has ${t.text.length} characters; the limit is ${HEADLINE_MAX_CHARS}.`);
  };
  s.coverOptions.forEach((t) => { titleLength(t); usable(t.factIds, t.id); });

  s.slides.forEach((x, i) => {
    const at = `Slide ${i + 1}`;
    const limit = SLIDE_LIMITS[x.job];
    if (!x.message) out.push(`${at} has no message: say in one sentence what it adds.`);
    if (x.message.length > max) out.push(`${at}: the message has ${x.message.length} characters; the limit is ${max}.`);
    titleLength(x.title);
    const words = slideWords(s, x);
    const most = wordLimit(x.job, ctx.platform);
    if (words > most) out.push(`${at} has ${words} required words; a ${x.job} slide holds ${most}. Say less, make a text optional, or move a point to its own slide.`);
    if (x.texts.length > limit.texts) out.push(`${at} has ${x.texts.length} texts besides its title; a ${x.job} slide holds ${limit.texts}.`);
    const inTitle = keyNumbers(x.title.text);
    for (const t of x.texts) {
      if (t.text.length > COPY_LIMITS.textChars) out.push(`${t.id} has ${t.text.length} characters; the limit is ${COPY_LIMITS.textChars}. Shorten it, or split it into an item and a detail.`);
      if (t.kind === 'label' && wordCount(t.text) > COPY_LIMITS.labelWords) out.push(`Label ${t.id} has ${wordCount(t.text)} words; a label has 1 to ${COPY_LIMITS.labelWords}.`);
      if (t.kind === 'source' && wordCount(t.text) > COPY_LIMITS.sourceWords) out.push(`Source ${t.id} has ${wordCount(t.text)} words; the limit is ${COPY_LIMITS.sourceWords}. Name who published it and when. What else matters about it goes in the note.`);
      const twice = t.kind === 'source' || t.kind === 'example' ? [] : [...keyNumbers(t.text)].filter((n) => inTitle.has(n));
      if (twice.length) out.push(`${t.id} says ${twice.join(', ')} again, which the title of ${at.toLowerCase()} already says. Say what the title leaves out, without the number.`);
    }
    [x.title, ...x.texts].forEach((t) => usable(t.factIds, t.id));

    const edge = x.job === 'cover' || x.job === 'closing';
    if (!edge && !x.showable.length) out.push(`${at}: showable is empty. The designer cannot draw from sentences alone: say at least one thing that could be shown.`);
    const texts = new Map(x.texts.map((t) => [t.id, t]));
    for (const v of x.showable) {
      const where = `${at}, showable "${clip(v.what)}"`;
      if (!v.what) out.push(`${at}: a showable does not say what could be drawn.`);
      const labels = v.labelIds.flatMap((id) => { const t = texts.get(id); return t ? [t] : []; });
      for (const t of labels) if (t.kind !== 'example' && wordCount(t.text) > COPY_LIMITS.labelWords) out.push(`${where} uses ${t.id} as a label, but it has ${wordCount(t.text)} words. Add a label of 1 to ${COPY_LIMITS.labelWords} words for it.`);
      usable(v.factIds, where);
      // The cover and the closing may show an image for the idea; sample words state nothing. Every other drawing states a relation.
      const onlyExamples = labels.length > 0 && labels.every((t) => t.kind === 'example');
      if (!edge && !v.factIds.length && !onlyExamples) out.push(`${where} has no fact behind it. A drawing states a relation, so it needs one, like a sentence.`);
    }
  });

  // One message per slide: no slide says what another one said.
  for (let i = 0; i < s.slides.length; i++) {
    for (let j = i + 1; j < s.slides.length; j++) {
      const [a, b] = [s.slides[i]!, s.slides[j]!];
      if (alike(a.title.text, b.title.text)) out.push(`Slides ${i + 1} and ${j + 1} have nearly the same title ("${clip(a.title.text)}" and "${clip(b.title.text)}"). Each slide says something new.`);
      else if (alike(a.message, b.message)) out.push(`Slides ${i + 1} and ${j + 1} have the same message. Put them together, or give one a message of its own.`);
    }
  }
  if (s.contentShape === 'steps' && !s.slides.some((x) => x.job === 'step')) out.push('contentShape is "steps", but no slide has the job "step". Give it to every slide that is one of the steps: the designer numbers them from it.');
  // The call to action stands on the closing beside its texts: said twice there, one of the two has to go.
  const twin = s.callToAction ? s.slides.at(-1)!.texts.find((t) => alike(t.text, s.callToAction!)) : undefined;
  if (twin) out.push(`callToAction says the same as ${twin.id} on the closing ("${clip(twin.text)}"). Keep one: remove ${twin.id}, or let it say something new.`);
  const cover = s.slides[0];
  for (const t of cover?.texts ?? []) {
    const told = s.slides.findIndex((x, i) => i > 0 && x.job !== 'closing' && alike(t.text, x.title.text));
    if (told > 0) out.push(`The cover gives slide ${told + 1} away: ${t.id} says "${clip(t.text)}". Make the reader want it instead.`);
  }
  const seen = new Map<string, string>();
  for (const t of s.slides.flatMap((x) => [x.title, ...x.texts])) {
    if (REPEATS_FINE.has(t.kind)) continue;
    const twin = seen.get(fold(t.text));
    // Two equal titles are named above.
    if (twin && t.kind !== 'title') out.push(`${t.id} repeats ${twin} word for word.`);
    else if (!twin) seen.set(fold(t.text), t.id);
  }

  // One cover title is used, and nobody knows yet which: a term only counts there when every one has it.
  const covers = cover ? [cover.title, ...s.coverOptions] : [];
  const sure = fold([...s.slides.flatMap((x, i) => [...(i ? [x.title.text] : []), ...x.texts.filter((t) => t.required).map((t) => t.text)]), s.callToAction ?? ''].join('\n'));
  for (const term of s.mustInclude) {
    if (sure.includes(fold(term)) || (covers.length && covers.every((h) => fold(h.text).includes(fold(term))))) continue;
    out.push(`"${term}" is in mustInclude, but in no title or required text exactly as written.`);
  }
  return out;
}

/** Inner slides whose pictures have nothing to read in them: a designer who draws a document there can only draw grey lines. */
export const withoutSamples = (s: Storyline): StorySlide[] =>
  s.slides.slice(1, -1).filter((x) => x.job !== 'data' && x.showable.length > 0 && !x.texts.some((t) => t.kind === 'example'));

/** The words as the claim check sees them, each with the slide it is on. The role is the kind, so a source line and example words get their own rules. */
export function storyClaimTexts(s: Storyline): ClaimText[] {
  const text = (t: CopyText, slide: StorySlide): ClaimText => ({
    partId: t.id, pageId: slide.id, name: `${slideName(s, slide.id).toLowerCase()}, ${slide.job}: ${t.kind}`, role: t.kind, text: t.text, factIds: t.factIds, block: false,
  });
  const last = s.slides.at(-1)!;
  return [
    ...s.slides.flatMap((x, i) => [x.title, ...(i ? [] : s.coverOptions), ...x.texts].map((t) => text(t, x))),
    ...(s.callToAction ? [{ partId: CTA_ID, pageId: last.id, name: 'call to action on the closing', role: 'small', text: s.callToAction, factIds: [], block: false }] : []),
    ...(s.postText ? [{ partId: POST_ID, pageId: last.id, name: 'the text of the post', role: 'body', text: s.postText, factIds: s.slides.flatMap((x) => [x.title, ...x.texts].flatMap((t) => t.factIds)).filter((f, i, all) => all.indexOf(f) === i), block: false }] : []),
  ];
}

/** What a number such as "5 mistakes" may count: the point slides, the inner slides, and the items of the carousel. */
export function storyCounts(s: Storyline): number[] {
  const inner = s.slides.slice(1, -1);
  return [inner.filter((x) => x.job === 'step').length, inner.filter((x) => x.job === 'point').length, inner.length, inner.flatMap((x) => x.texts).filter((t) => t.kind === 'item').length].filter((n) => n >= 2);
}
