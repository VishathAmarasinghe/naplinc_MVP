import {
  DEFAULT_SLIDES, MAX_PAGES, MIN_SLIDES, RESEARCH_LIMITS, TEAM_LIMITS, untrusted,
  type Concept, type CopyChange, type CopyText, type Fact, type Platform, type Source, type Storyline, type TeamMessage,
} from '@vb/schema';
import type { RunInput } from '../nodes/ingest.ts';
import { sourcesForPrompt } from '../nodes/sourceText.ts';
import { diffStoryline, stepOf } from './storyline.ts';

/**
 * What an agent receives. The agents write in their own words; code adds the basics that even a good colleague forgets
 * (plan A4), so a message is never thin.
 */

export const ANSWER_LABEL = 'Your answer';
export const COMMENT_LABEL = 'Your comment';

export const wordsIn = (t: string) => t.trim().split(/\s+/).filter(Boolean).length;
/** Too short to explain the situation, what was tried and what is needed. */
export const isThin = (message: string) => wordsIn(message) < TEAM_LIMITS.messageMinWords;

const bullets = (xs: string[]) => xs.map((x) => `- ${x}`).join('\n');

/** The user's own words: what they typed or linked, and what they answered and commented since. */
export function requestText(input: RunInput, sources: Source[]): string {
  const parts = [input, ...(input.extraSources ?? [])].map((p, i) => (p.kind === 'link' ? `Link: ${p.url ?? ''}` : p.kind === 'file' ? `File: ${sources.find((s) => s.kind === 'file' && s.id === `s${i + 1}`)?.label ?? 'an uploaded document'}` : p.text ?? ''));
  const later = sources.filter((s) => s.label === ANSWER_LABEL || s.label === COMMENT_LABEL).map((s) => `${s.label === ANSWER_LABEL ? 'Later, asked a question, the user answered' : 'Later, the user commented on the words'}: ${s.paragraphs.map((p) => p.text).join(' ')}`);
  return [...parts, ...later].join('\n\n');
}

/** The storyline as an agent or a person reads it: each slide with its words, what could be shown, and the facts behind it. */
export function storylineText(s: Storyline, facts: Fact[]): string {
  const line = (t: CopyText) => `[${t.id}] ${t.kind}${t.required || t.kind === 'headline' ? '' : ', optional'}: "${t.text}"${t.factIds.length ? ` (${t.factIds.join(', ')})` : ''}${t.byUser ? ' (the user wrote this)' : ''}${t.note ? ` — ${t.note}` : ''}`;
  const used = new Set(s.slides.flatMap((x) => [...[x.title, ...x.texts].flatMap((t) => t.factIds), ...x.showable.flatMap((v) => v.factIds)]).concat(s.coverOptions.flatMap((t) => t.factIds)));
  const behind = facts.filter((f) => used.has(f.id));
  return [
    `Audience: ${s.audience}`, `Core message: ${s.coreMessage}`, `Angle: ${s.angle}`, `Tone: ${s.tone}. Content shape: ${s.contentShape}.`,
    `The cover promises: ${s.promise}`, `The closing keeps it: ${s.payoff}`,
    ...s.slides.flatMap((x, i) => [
      '', `### Slide ${i + 1} of ${s.slides.length} (${x.id}, ${x.job}${((p) => (p ? ` ${p.n} of ${p.of}` : ''))(stepOf(s, x.id))}): ${x.message}`,
      line(x.title), ...(i ? [] : s.coverOptions.map((t) => `or ${line(t)}`)), ...x.texts.map(line),
      ...(x === s.slides.at(-1) && s.callToAction ? [`Call to action: "${s.callToAction}"${s.callToActionByUser ? ' (the user wrote this)' : ''}`] : []),
      ...x.groups.map((g) => `Belongs together, ${g.name}: ${g.textIds.join(', ')}${g.note ? ` — ${g.note}` : ''}`),
      ...x.showable.map((v) => `Could be shown: ${v.what}${v.labelIds.length ? ` · labels ${v.labelIds.join(', ')}` : ''}${v.factIds.length ? ` · facts ${v.factIds.join(', ')}` : ''}${v.note ? ` — ${v.note}` : ''}`),
      ...(x.note ? [`How it follows: ${x.note}`] : []),
    ]),
    ...(s.mustInclude.length ? ['', `Exactly as written: ${s.mustInclude.map((x) => `"${x}"`).join(', ')}`] : []),
    ...(s.postText ? ['', `The text of the post it is attached to:\n${s.postText}`] : []),
    '', `What matters most: ${s.priorities}`,
    '', 'Facts behind the words:', ...(behind.length ? behind.map((f) => `- ${f.id}: ${f.claim} (quote: "${f.quote}")`) : ['(none)']),
  ].join('\n');
}

/** The storyline with its sources as a page for people to read (source/storyline.md). */
export function storylineDocument(s: Storyline, facts: Fact[], sources: Source[]): string {
  const used = new Set(s.slides.flatMap((x) => [x.title, ...x.texts].flatMap((t) => t.factIds)));
  const from = sources.filter((x) => facts.some((f) => used.has(f.id) && f.sourceId === x.id));
  return [
    `# ${s.slides[0]!.title.text}`, '', storylineText(s, facts), '', '## Sources', '',
    ...(from.length ? from.map((x) => `- ${x.id}: ${[x.publisher, x.title, x.label, x.publishedAt?.slice(0, 10)].filter(Boolean).join(', ') || x.kind}${x.url ? ` <${x.url}>` : ''}`) : ['(none)']), '',
  ].join('\n');
}

export const changeText = (changes: CopyChange[]): string => bullets(changes.map((c) => {
  const who = c.byUser ? ' (the user\'s own words: keep them)' : '';
  if (c.before === null) return `[${c.id}] new: "${c.after}"${who}`;
  return c.after === null ? `[${c.id}] removed: "${c.before}"` : `[${c.id}] "${c.before}" is now "${c.after}"${who}`;
}));

const GIVEN: Record<RunInput['kind'], string> = { idea: 'an idea', link: 'a link (already read, below)', notes: 'notes' };

/** The content agent's first message: what was asked, for where, the sources, and whether it may search. */
export function firstContentMessage(input: RunInput, sources: Source[], platform: Platform, canSearch: boolean): string {
  const files = (input.extraSources ?? []).filter((x) => x.kind === 'file').length;
  return [
    `A new carousel for ${platform.name}. ${platform.designNotes}`,
    input.slides ? `The user wants ${input.slides} slides.` : `The user named no number of slides here: when their text asks for one, use it; else about ${DEFAULT_SLIDES} is usual, and ${MIN_SLIDES} to ${MAX_PAGES} are possible.`,
    ...(platform.strictWords ? [`On ${platform.name} no slide holds more than ${platform.maxWords} words.`] : []),
    `The user gave: ${GIVEN[input.kind]}${files ? ` and ${files === 1 ? 'a file' : `${files} files`} (below)` : ''}.`,
    canSearch ? `You may search the web with \`research\`, at most ${RESEARCH_LIMITS.questionsPerRun} questions. Decide first whether the material needs it.` : 'There is no web search in this run: work with this material alone.',
    '',
    sourcesForPrompt(sources),
    '',
    `You have ${TEAM_LIMITS.contentFirstSteps} steps to hand over the storyline.`,
  ].join('\n');
}

/** The user's comment on the words, as the content agent reads it. */
export function commentMessage(comment: string, sourceId: string, changes: CopyChange[]): string {
  return [
    'The user read your words and asks for a change:',
    `"${comment}"`,
    `The comment is saved as source ${sourceId}, so you can quote new information from it.`,
    ...(changes.length ? ['', 'The user also changed these words. Keep them unless the comment asks for something else:', changeText(changes)] : []),
    '',
    `Change what the comment asks for and leave the rest as it is. Save the whole storyline again, then write to the designer again. You have ${TEAM_LIMITS.contentReplySteps} steps.`,
  ].join('\n');
}

/** What the content agent learns when the user approves. */
export const approvedMessage = (storyline: Storyline, changes: CopyChange[]): string =>
  `The user approved the words (version ${storyline.version})${changes.length ? `, with these changes:\n${changeText(changes)}` : ' as you wrote them.'}`;

/** The hand-over as the designer receives it: the agent's message, then everything it needs, added by code. */
export function handoverText(m: TeamMessage, at: { storyline: Storyline; facts: Fact[]; sources: Source[]; input: RunInput; changes: CopyChange[] }): string {
  return [
    `Message ${m.id} from the content agent:`,
    '', m.text, '',
    '---', 'Added automatically:', '',
    `## What the user asked for\n${untrusted(requestText(at.input, at.sources), 'user_request')}`, '',
    `## The approved storyline (version ${at.storyline.version})\n${untrusted(storylineText(at.storyline, at.facts), 'approved_words')}`, '',
    `## Changed since the message was written\n${at.changes.length ? changeText(at.changes) : 'Nothing.'}`,
  ].join('\n');
}

/** What the user asked for and what the content agent wrote at the hand-over, for a designer who was not in that conversation. */
export function backgroundText(letter: string | null, at: { input: RunInput; sources: Source[] }): string {
  return [
    `## What the user asked for\n${untrusted(requestText(at.input, at.sources), 'user_request')}`,
    ...(letter ? [`## What the content agent wrote to the designer\n${letter}`] : []),
  ].join('\n\n');
}

/** The next message id of a conversation: ids go on over the hand-over, the drafts and the polish. */
export const nextMessageId = (messages: TeamMessage[]) => `m${messages.length + 1}`;
/** The last message one side sent: what the other side's next message answers. */
export const lastFrom = (messages: TeamMessage[], from: TeamMessage['from']) => messages.filter((m) => m.from === from).at(-1) ?? null;

type Basics = { storyline: Storyline; facts: Fact[]; sources: Source[]; input: RunInput };

/**
 * What the content agent receives from the designer (plan A4): the designer's own words, then what code sees on the page.
 * The picture of the version goes with it.
 */
export function designerMessageText(m: TeamMessage, at: Basics & {
  concept: Pick<Concept, 'id' | 'idea'>; slideId: string; version: number | null; notOnPage: string[]; space: string[]; parts: string[];
  /** This conversation's number for this look. */
  exchange: number; stage: 'draft' | 'polish';
}): string {
  return [
    `Message ${m.id} from the designer, working on direction ${at.concept.id} ("${at.concept.idea}"), about slide ${at.slideId}${at.version ? `, version ${at.version} (its picture is attached)` : ', before its first drawing'}:`,
    '', m.text, '',
    '---', 'Added automatically:', '',
    `## What the user asked for\n${untrusted(requestText(at.input, at.sources), 'user_request')}`, '',
    `## This draft's words (version ${at.storyline.version})\n${untrusted(storylineText(at.storyline, at.facts), 'approved_words')}`, '',
    `## Not on slide ${at.slideId} yet\n${at.version === null ? 'Nothing is drawn yet.' : at.notOnPage.length ? bullets(at.notOnPage) : 'Every text is on it.'}`, '',
    `## Measured empty areas\n${at.space.length ? bullets(at.space) : 'None measured.'}`,
    ...(at.parts.length ? ['', `## Parts the designer points to\n${at.parts.join('\n')}`] : []),
    '', '---',
    `This is conversation ${at.exchange} of at most ${TEAM_LIMITS.exchanges} for this look. Answer with message_designer; you have ${TEAM_LIMITS.contentReplySteps} steps. New words count only once save_storyline accepts them, and they belong to this draft alone: the other drafts keep theirs. The slides stay the same in number, order and job: they are being drawn.`,
    at.stage === 'draft'
      ? 'Three drafts are made at once, so the user is asked nothing now. If only the user can supply what is missing, say so to the designer and how to do without it: it can be asked after the user picks a draft.'
      : 'The user picked this draft. If only the user can supply what is missing, you may ask them once.',
  ].join('\n');
}

/** What the designer receives with the content agent's reply (plan A4): the reply, then what changed in the words. */
export function replyText(m: TeamMessage, at: Basics & { before: Storyline; open: string[]; exchangesLeft: number }): string {
  const changes = diffStoryline(at.before, at.storyline);
  return [
    `Reply ${m.id} from the content agent${m.replyTo ? ` to your message ${m.replyTo}` : ''}:`,
    '', m.text, '',
    '---', 'Added automatically:', '',
    `## Changed in the words since your message\n${changes.length ? changeText(changes) : `Nothing: the words are as they were (version ${at.storyline.version}).`}`,
    ...(at.open.length ? ['', `## Proposed, but refused by the checks, so not in the words\n${bullets(at.open)}`] : []),
    ...(changes.length ? ['', `## The words now (version ${at.storyline.version}): the slides are checked against these\n${untrusted(storylineText(at.storyline, at.facts), 'approved_words')}`] : []),
    '', `## What the user asked for\n${untrusted(requestText(at.input, at.sources), 'user_request')}`,
    '', at.exchangesLeft > 0
      ? `You can write to the content agent ${at.exchangesLeft} more time${at.exchangesLeft === 1 ? '' : 's'} for this look.`
      : 'That was your last conversation with the content agent for this look: from now on, solve the slides with these words.',
  ].join('\n');
}

/** What the designer reads when the content agent could not answer. */
export const noReplyText = (why: string): string =>
  `(The content agent could not answer: ${why}.) The words stay as they are.`;

/** What the content agent reads after the pick, when the user answered the question it noted during the draft. */
export function afterPickText(conceptId: string, question: string, answer: Source): string {
  return [
    `The user picked direction ${conceptId}. While it was drafted you noted a question for them: "${question}"`,
    `They answered. The answer is saved as source ${answer.id}, so you can quote it:`,
    '', sourcesForPrompt([answer]), '',
    `If it makes the carousel clearly better, save what you use as facts, save the storyline, and tell the designer what changed and why. The slides stay the same in number, order and job. If it changes nothing, tell the designer that, and why. You have ${TEAM_LIMITS.contentReplySteps} steps.`,
  ].join('\n');
}
