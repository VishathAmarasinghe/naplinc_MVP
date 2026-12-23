import { MessageArgsSchema, SaveCopyArgsSchema, type CopySheet, type MessageArgs, type SaveCopyArgs } from '@vb/schema';
import { judgeTexts, type Verdict } from '../../nodes/claimCheck.ts';
import { BudgetExceededError, type RunBudget } from '../../models/budget.ts';
import { platformFor } from '../../prompts/vars.ts';
import { allTexts, cleanCopy, codeVerdicts, copyClaimTexts, diffCopy, nextCopy, requiredWords, structureProblems, verdictKey, wordProblems } from '../copy.ts';
import type { TeamTool } from '../loop.ts';
import { changeText, isThin } from '../messages.ts';
import { wordsDir, type ContentCtx, type ContentWork } from './state.ts';

/** The approved words of the run; a draft keeps its own in concepts/<id>/words/. */
export const COPY_FILE = 'source/copy.json';

/**
 * The claim check of the words (plan phase 1): code judges numbers, the cheap model the rest, and only what is new. The
 * user's own words are not judged. Returns the flagged texts as lines for the agent, and the texts nobody could check.
 */
async function checkClaims(ctx: ContentCtx, w: ContentWork, copy: CopySheet, budget: RunBudget): Promise<{ flagged: string[]; unchecked: string[]; judged: Record<string, Verdict> }> {
  const texts = copyClaimTexts(copy);
  const theirs = new Set(allTexts(copy).filter((t) => t.byUser).map((t) => t.id));
  const own = texts.filter((t) => !theirs.has(t.partId));
  const verdicts = codeVerdicts(copy, texts, w.facts, w.sources);
  const judged = { ...w.judged };
  const ask = own.filter((t) => !verdicts.has(t.partId) && !judged[verdictKey(t)]);
  if (ask.length) {
    const answer = await judgeTexts(ctx.rt, { projectId: ctx.projectId, runId: ctx.runId, budget }, { texts, ask, approved: w.facts.filter((f) => f.approved), items: [], mustInclude: [], sources: w.sources, words: true })
      .catch((err: unknown) => {
        if (err instanceof BudgetExceededError) throw err;
        console.error('[save_copy] claim check', err instanceof Error ? err.message : err);
        return null;
      });
    for (const v of answer?.data.texts ?? []) {
      const t = ask.find((x) => x.partId === v.partId);
      if (t) judged[verdictKey(t)] = { verdict: v.verdict, reason: v.reason, by: 'model', ...(v.suggestion?.trim() ? { suggestion: v.suggestion.trim() } : {}) };
    }
  }
  const flagged: string[] = [];
  const unchecked: string[] = [];
  for (const t of own) {
    const v = verdicts.get(t.partId) ?? judged[verdictKey(t)];
    if (!v) unchecked.push(t.partId);
    else if (v.verdict === 'overstated' || v.verdict === 'unsupported') flagged.push(`${t.partId} "${t.text}" is ${v.verdict}: ${v.reason}.${v.suggestion ? ` ${v.suggestion}` : ''}`);
  }
  return { flagged, unchecked, judged };
}

export function saveCopyTool(ctx: ContentCtx): TeamTool<SaveCopyArgs, ContentWork> {
  return {
    name: 'save_copy',
    description: 'Save the words of the post. Send the complete set every time, also when only one text changes, and keep the ids. Save your facts first, because texts and drawings point to them. The words are checked against the facts and the limits. When something is wrong, nothing is saved and you get every problem at once.',
    schema: SaveCopyArgsSchema,
    label: () => 'Writing the words',
    run: async (args, w, { budget }) => {
      const clean = cleanCopy(args);
      const broken = structureProblems(clean);
      if (broken.length) return { text: `Not saved. The words do not fit together:\n${broken.map((x) => `- ${x}`).join('\n')}` };
      const copy = nextCopy(clean, w.copy);
      const platform = platformFor(ctx.rt, ctx.input.platform);
      const { flagged, unchecked, judged } = await checkClaims(ctx, w, copy, budget);
      const problems = [...wordProblems(clean, { facts: w.facts, platform }), ...flagged];
      if (problems.length) {
        const best = !w.attempt || problems.length <= w.attempt.problems.length ? { copy, problems } : w.attempt;
        return { text: `Not saved. Correct these and send the complete words again:\n${problems.map((x) => `- ${x}`).join('\n')}`, patch: { judged, attempt: best } };
      }
      await ctx.rt.store.writeProjectFile(ctx.projectId, `${wordsDir(ctx)}/copy.json`, JSON.stringify(copy, null, 2));
      ctx.emit({ type: 'copy_saved', version: copy.version, headline: copy.headline.text, texts: copy.texts.length, ...(ctx.branch ? { branch: ctx.branch } : {}) });
      const words = requiredWords(copy);
      const changes = w.copy ? diffCopy(w.copy, copy) : [];
      const text = [
        `Saved as version ${copy.version}. The required texts have ${words} words; ${platform.name} pages hold about ${platform.maxWords}.${words > platform.maxWords ? ' That is a lot: make the texts that are not needed optional, or shorten them.' : ''}`,
        ...(changes.length ? [`Changed:\n${changeText(changes)}`] : []),
        ctx.stage === 'words'
          ? 'These words can go to the designer: write to them with message_designer now. Save again only when something is clearly wrong: the headline needs a second reading, a number can be misread, or a text adds nothing. Do not polish; a reworded headline is often worse.'
          : 'Now answer the designer with message_designer, and say what you changed and why.',
      ].join('\n\n');
      return { text, patch: { copy, judged, unchecked, attempt: null } };
    },
  };
}

export function messageDesignerTool(): TeamTool<MessageArgs, ContentWork> {
  return {
    name: 'message_designer',
    description: 'Write to the designer. This ends your turn. The first time it hands over the words: the user reads them, then the designer starts; later it answers the designer\'s message. The saved words, their facts and the user\'s request are attached for you, so do not repeat them. Explain what the designer cannot see in them: what the post is really about, what matters most and why, what could be shown and what it would explain, what belongs together, what may be left out, and what must not be misunderstood. When you answer, say what you changed and why, or why you did not.',
    schema: MessageArgsSchema,
    label: () => 'Writing to the designer',
    run: async ({ message }, w) => {
      if (!w.copy) return { text: 'Not sent: there are no saved words yet. Save them with save_copy first.' };
      if (isThin(message) && !w.sentBack) {
        return { text: 'Not sent: this says too little for a colleague who was not there. Explain the situation, why you wrote it this way, what matters most and what you would show, then send it again.', patch: { sentBack: true } };
      }
      if (!message.trim()) return { text: 'Not sent: the message is empty.' };
      return { text: 'Sent.', patch: { message: message.trim() }, end: true };
    },
  };
}
