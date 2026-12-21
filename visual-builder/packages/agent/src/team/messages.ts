import { TEAM_LIMITS, untrusted, type CopyChange, type CopySheet, type CopyText, type Fact, type Platform, type Source, type TeamMessage } from '@vb/schema';
import type { RunInput } from '../nodes/ingest.ts';
import { sourcesForPrompt } from '../nodes/sourceText.ts';
import { headlinesOf } from './copy.ts';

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
  const parts = [input, ...(input.extraSources ?? [])].map((p) => (p.kind === 'link' ? `Link: ${p.url ?? ''}` : p.text ?? ''));
  const later = sources.filter((s) => s.label === ANSWER_LABEL || s.label === COMMENT_LABEL).map((s) => `${s.label === ANSWER_LABEL ? 'Later, asked a question, the user answered' : 'Later, the user commented on the words'}: ${s.paragraphs.map((p) => p.text).join(' ')}`);
  return [...parts, ...later].join('\n\n');
}

/** The current words with what each one is for and the facts behind it. */
export function copyText(c: CopySheet, facts: Fact[]): string {
  const line = (t: CopyText) => `[${t.id}] ${t.kind}${t.required ? '' : ', optional'}: "${t.text}"${t.factIds.length ? ` (${t.factIds.join(', ')})` : ''}${t.byUser ? ' (the user wrote this)' : ''}${t.note ? ` — ${t.note}` : ''}`;
  const used = new Set([...headlinesOf(c), ...c.texts].flatMap((t) => t.factIds).concat(c.showable.flatMap((s) => s.factIds)));
  const heads = headlinesOf(c);
  return [
    `Audience: ${c.audience}`,
    `Core message: ${c.coreMessage}`,
    `Angle: ${c.angle}`,
    `Tone: ${c.tone}. Content shape: ${c.contentShape}.`,
    '',
    heads.length > 1 ? 'Headline (use one of these):' : 'Headline:', ...heads.map(line),
    '', 'Texts, in reading order:', ...(c.texts.length ? c.texts.map(line) : ['(none)']),
    `Call to action: ${c.callToAction ? `"${c.callToAction}"${c.callToActionByUser ? ' (the user wrote this)' : ''}` : 'none'}`,
    ...(c.groups.length ? ['', 'Belongs together:', ...c.groups.map((g) => `- ${g.name}: ${g.textIds.join(', ')}${g.note ? ` — ${g.note}` : ''}`)] : []),
    ...(c.showable.length ? ['', 'Could be shown as a picture:', ...c.showable.map((s) => `- ${s.what}${s.labelIds.length ? ` · labels ${s.labelIds.join(', ')}` : ''}${s.factIds.length ? ` · facts ${s.factIds.join(', ')}` : ''}${s.note ? ` — ${s.note}` : ''}`)] : []),
    ...(c.mustInclude.length ? ['', `Exactly as written: ${c.mustInclude.map((x) => `"${x}"`).join(', ')}`] : []),
    '', `What matters most: ${c.priorities}`,
    '', 'Facts behind the words:', ...(facts.some((f) => used.has(f.id)) ? facts.filter((f) => used.has(f.id)).map((f) => `- ${f.id}: ${f.claim} (quote: "${f.quote}")`) : ['(none)']),
  ].join('\n');
}

export const changeText = (changes: CopyChange[]): string => bullets(changes.map((c) => {
  const who = c.byUser ? ' (the user\'s own words: keep them)' : '';
  if (c.before === null) return `[${c.id}] new: "${c.after}"${who}`;
  return c.after === null ? `[${c.id}] removed: "${c.before}"` : `[${c.id}] "${c.before}" is now "${c.after}"${who}`;
}));

/** The content agent's first message: what was asked, for where, and the sources. */
export function firstContentMessage(input: RunInput, sources: Source[], platform: Platform): string {
  return [
    `A new post for ${platform.name}: one page, 1080×1350.`,
    `${platform.designNotes} A page here holds ${platform.strictWords ? 'at most' : 'about'} ${platform.maxWords} words${platform.strictWords ? ', no more' : ''}.`,
    `The user gave: ${input.kind === 'idea' ? 'an idea' : input.kind === 'link' ? 'a link (already read, below)' : 'notes'}.`,
    '',
    sourcesForPrompt(sources),
    '',
    `You have ${TEAM_LIMITS.contentFirstSteps} steps to hand over the words.`,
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
    `Change what the comment asks for and leave the rest as it is. Save all the words again, then write to the designer again. You have ${TEAM_LIMITS.contentReplySteps} steps.`,
  ].join('\n');
}

/** What the content agent learns when the user approves. */
export const approvedMessage = (copy: CopySheet, changes: CopyChange[]): string =>
  `The user approved the words (version ${copy.version})${changes.length ? `, with these changes:\n${changeText(changes)}` : ' as you wrote them.'}`;

/** The hand-over as the designer receives it: the agent's message, then everything it needs, added by code. */
export function handoverText(m: TeamMessage, at: { copy: CopySheet; facts: Fact[]; sources: Source[]; input: RunInput; changes: CopyChange[] }): string {
  return [
    `Message ${m.id} from the content agent:`,
    '', m.text, '',
    '---', 'Added automatically:', '',
    `## What the user asked for\n${untrusted(requestText(at.input, at.sources), 'user_request')}`, '',
    `## The approved words (version ${at.copy.version})\n${untrusted(copyText(at.copy, at.facts), 'approved_words')}`, '',
    `## Changed since the message was written\n${at.changes.length ? changeText(at.changes) : 'Nothing.'}`,
  ].join('\n');
}
