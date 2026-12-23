import { AskUserArgsSchema, ReadSourceArgsSchema, TEAM_LIMITS, type AskUserArgs, type ReadSourceArgs, type Source } from '@vb/schema';
import type { ResumeValue } from '../../graph/interrupts.ts';
import { sourcesForPrompt } from '../../nodes/sourceText.ts';
import { FetchError, fetchPage } from '../../sources/fetchSource.ts';
import { splitParagraphs } from '../../sources/paragraphs.ts';
import type { TeamTool } from '../loop.ts';
import { ANSWER_LABEL, requestText } from '../messages.ts';
import { wordsDir, type ContentCtx, type ContentWork } from './state.ts';

const LINK = /https?:\/\/[^\s<>"')\]]+/gi;
const hrefOf = (t: string): string | null => { try { return new URL(t.trim().replace(/[.,;:!?]+$/, '')).href; } catch { return null; } };

export const nextSourceId = (sources: Source[]) => `s${Math.max(0, ...sources.map((s) => Number(/^s(\d+)$/.exec(s.id)?.[1] ?? 0))) + 1}`;
export const saveSources = (ctx: Pick<ContentCtx, 'rt' | 'projectId' | 'branch'>, sources: Source[]) =>
  ctx.rt.store.writeProjectFile(ctx.projectId, `${wordsDir(ctx)}/source.json`, JSON.stringify(sources, null, 2));

/** What the user typed, as a source the facts can quote. */
export const userSource = (sources: Source[], label: string, text: string): Source =>
  ({ id: nextSourceId(sources), kind: 'notes', role: 'original', label, paragraphs: splitParagraphs(text) });

export function readSourceTool(ctx: ContentCtx): TeamTool<ReadSourceArgs, ContentWork> {
  return {
    name: 'read_source',
    description: 'Read a page the user linked to or the research found, or read a saved source again. Your first message already holds the sources the user gave, so use this only for a link inside their text, for a found page you need more from, or for a source you need to see again. A new page is saved as a source you can quote.',
    schema: ReadSourceArgsSchema,
    label: (a) => (/^s\d+$/.test(a.target.trim()) ? 'Reading a source again' : 'Reading a linked page'),
    run: async ({ target }, w) => {
      // Of a found page only the used passages are saved: asked for by its address, the whole page is read.
      const saved = w.sources.find((s) => s.id === target.trim() || (s.kind !== 'web' && s.url && s.url === hrefOf(target)));
      if (saved) return { text: sourcesForPrompt([saved]) };
      const href = hrefOf(target);
      if (!href) return { text: `There is no source "${target}". Saved sources: ${w.sources.map((s) => s.id).join(', ')}.` };
      // The user and the search decide which pages are opened, never a page: its text could name an address to send something to.
      const given = [...w.found.map(hrefOf), ...[...requestText(ctx.input, w.sources).matchAll(LINK)].map((m) => hrefOf(m[0]))];
      if (!given.includes(href)) return { text: 'Not read: neither the user nor the research gave this link. Work with the sources you have, or ask the user.' };
      try {
        const { source, raw } = await fetchPage(href, ctx.fetch);
        const byUser = !w.found.map(hrefOf).includes(href);
        const added: Source = { ...source, ...(byUser ? {} : { kind: 'web' as const }), id: nextSourceId(w.sources) };
        const sources = [...w.sources, added];
        await ctx.rt.store.writeProjectFile(ctx.projectId, `${wordsDir(ctx)}/fetched-${added.id}.html`, raw);
        await saveSources(ctx, sources);
        return { text: `Saved as source ${added.id}.\n\n${sourcesForPrompt([added])}`, patch: { sources } };
      } catch (err) {
        if (!(err instanceof FetchError)) throw err;
        return { text: `The page could not be read (${err.reason}). Work with the sources you have, or ask the user to paste its text.` };
      }
    },
  };
}

export function askUserTool(ctx: ContentCtx): TeamTool<AskUserArgs, ContentWork> {
  const allowed = (w: ContentWork) => ctx.stage !== 'draft' && w.questions < ctx.askLimit;
  return {
    name: 'ask_user',
    description: `Ask the user one short question and wait for the answer. Only for something that is missing, that only they know, and that would make the carousel clearly better: a number, an experience, an opinion, an example. At most ${TEAM_LIMITS.questionsBeforeDrafts} questions before the drafts and ${TEAM_LIMITS.questionsAfterPick} after the user picks one. While the three drafts are made the user is asked nothing: your question is noted, and asked only if the user picks that draft. The answer is saved as a source you can quote.`,
    schema: AskUserArgsSchema,
    label: () => (ctx.stage === 'draft' ? 'Noting a question for later' : 'Asking you a question'),
    pause: (a, w) => (ctx.mode === 'batch' || !allowed(w) || !a.question.trim() ? null : { kind: 'question', data: { question: a.question.trim(), reason: a.reason.trim() } }),
    run: async (a, w, { resume }) => {
      if (!a.question.trim()) return { text: 'The question is empty.' };
      if (ctx.stage === 'draft') {
        if (w.pendingQuestion) return { text: `A question is noted already ("${w.pendingQuestion.question}"). Tell the designer what is missing and how to work without it.` };
        return {
          text: 'Not asked now: three drafts are made at the same time, so the user is asked nothing until they pick one. Your question is noted, and asked if they pick this draft. Meanwhile tell the designer what is missing and how to work without it, and claim nothing you do not know.',
          patch: { pendingQuestion: { question: a.question.trim(), reason: a.reason.trim() } },
        };
      }
      if (!allowed(w)) return { text: ctx.stage === 'polish' ? 'The user cannot be asked again for this carousel. Answer the designer with what you have, and claim nothing you do not know.' : `You already asked ${w.questions} questions. Write the carousel with what you have, and claim nothing you do not know.` };
      const v = resume as Extract<ResumeValue, { kind: 'question' }> | undefined;
      const answer = (ctx.mode === 'batch' ? (w.questions === 0 ? ctx.scenarioAnswer : null) : v?.answer)?.trim();
      const questions = w.questions + 1;
      if (!answer) return { text: 'The user skipped the question. Write the carousel without it, and claim nothing you do not know.', patch: { questions } };
      const added = userSource(w.sources, ANSWER_LABEL, answer);
      const sources = [...w.sources, added];
      await saveSources(ctx, sources);
      return { text: `The user answered. Saved as source ${added.id}; save what you use from it as facts.\n\n${sourcesForPrompt([added])}`, patch: { questions, sources } };
    },
  };
}
