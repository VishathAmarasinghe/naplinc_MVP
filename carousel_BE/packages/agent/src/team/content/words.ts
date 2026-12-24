import { MessageArgsSchema, SaveStorylineArgsSchema, type MessageArgs, type SaveStorylineArgs, type Storyline } from '@vb/schema';
import { judgeTexts, type Verdict } from '../../nodes/claimCheck.ts';
import { BudgetExceededError, type RunBudget } from '../../models/budget.ts';
import { platformFor } from '../../prompts/vars.ts';
import { allTexts, codeVerdicts, verdictKey } from '../copy.ts';
import type { TeamTool } from '../loop.ts';
import { changeText, isThin, storylineDocument } from '../messages.ts';
import { diffStoryline, nextStoryline, slideName, slideWords, storyClaimTexts, storyCounts, storyProblems, sameSlidesProblems, structureProblems, wholeWords, withoutSamples, wordLimit } from '../storyline.ts';
import { wordsDir, type ContentCtx, type ContentWork } from './state.ts';

/** The storyline of the run; a draft keeps its own in concepts/<id>/words/. */
export const STORYLINE_FILE = 'source/storyline.json';

/** storyline.json for code and storyline.md for people. */
export async function saveStorylineFiles(ctx: Pick<ContentCtx, 'rt' | 'projectId' | 'branch'>, at: { storyline: Storyline } & Pick<ContentWork, 'facts' | 'sources'>): Promise<void> {
  const write = (file: string, data: string) => ctx.rt.store.writeProjectFile(ctx.projectId, `${wordsDir(ctx)}/${file}`, data);
  await Promise.all([write('storyline.json', JSON.stringify(at.storyline, null, 2)), write('storyline.md', storylineDocument(at.storyline, at.facts, at.sources))]);
}

/**
 * The claim check of the words: code judges numbers, the cheap model the rest, and only what is new. The user's own words
 * are not judged. Returns the flagged texts as lines for the agent, and the texts nobody could check.
 */
async function checkClaims(ctx: ContentCtx, w: ContentWork, story: Storyline, budget: RunBudget): Promise<{ flagged: string[]; unchecked: string[]; judged: Record<string, Verdict> }> {
  const texts = storyClaimTexts(story);
  const theirs = new Set(allTexts(wholeWords(story)).filter((t) => t.byUser).map((t) => t.id));
  const own = texts.filter((t) => !theirs.has(t.partId));
  const verdicts = codeVerdicts(texts, { facts: w.facts, sources: w.sources, pages: story.slides.length, counts: storyCounts(story) });
  const judged = { ...w.judged };
  const ask = own.filter((t) => !verdicts.has(t.partId) && !judged[verdictKey(t)]);
  if (ask.length) {
    const answer = await judgeTexts(ctx.rt, { projectId: ctx.projectId, runId: ctx.runId, budget }, { texts, ask, approved: w.facts.filter((f) => f.approved), items: [], mustInclude: [], sources: w.sources, words: true })
      .catch((err: unknown) => {
        if (err instanceof BudgetExceededError) throw err;
        console.error('[save_storyline] claim check', err instanceof Error ? err.message : err);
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
    else if (v.verdict === 'overstated' || v.verdict === 'unsupported') flagged.push(`${slideName(story, t.pageId)}: ${t.partId} "${t.text}" is ${v.verdict}: ${v.reason}.${v.suggestion ? ` ${v.suggestion}` : ''}`);
  }
  return { flagged, unchecked, judged };
}

/** Asked once, with the titles: only the content agent may write the words that stand inside a drawn thing. */
function samplesAsked(story: Storyline): string {
  const bare = withoutSamples(story).map((x) => slideName(story, x.id).toLowerCase());
  return bare.length ? `\nAnd look into the pictures: ${bare.join(', ')} ${bare.length === 1 ? 'has' : 'have'} no sample words. Whatever is written on the thing in the picture, a line in a log, a note, a message, only you can write; without it the designer draws empty boxes. Add 1 to 3 texts of the kind "example" where something is written, and leave a slide alone when its picture needs no writing.` : '';
}

export function saveStorylineTool(ctx: ContentCtx): TeamTool<SaveStorylineArgs, ContentWork> {
  return {
    name: 'save_storyline',
    description: 'Save the storyline: every slide with its job, its one message and its words. Send the complete storyline every time, also when only one text changes, and keep the ids. Save your facts first, because texts and drawings point to them. It is checked against the facts, the limits and the rules of a story. When something is wrong, nothing is saved and you get every problem at once.',
    schema: SaveStorylineArgsSchema,
    label: () => 'Writing the storyline',
    run: async (args, w, { budget, left }) => {
      const story = nextStoryline(args, w.storyline);
      const broken = structureProblems(story, ctx.input.slides);
      // Once slides are drawn from the storyline, a slide more or less would leave the drawings without their words.
      if (ctx.stage !== 'words' && w.storyline) broken.push(...sameSlidesProblems(w.storyline, story));
      if (broken.length) return { text: `Not saved. The storyline does not fit together:\n${broken.map((x) => `- ${x}`).join('\n')}` };
      const platform = platformFor(ctx.rt, ctx.input.platform);
      const { flagged, unchecked, judged } = await checkClaims(ctx, w, story, budget);
      const problems = [...storyProblems(story, { facts: w.facts, platform }), ...flagged];
      if (problems.length) {
        const best = !w.attempt || problems.length <= w.attempt.problems.length ? { storyline: story, problems } : w.attempt;
        return { text: `Not saved. Correct these and send the complete storyline again:\n${problems.map((x) => `- ${x}`).join('\n')}`, patch: { judged, attempt: best } };
      }
      await saveStorylineFiles(ctx, { storyline: story, facts: w.facts, sources: w.sources });
      const words = wholeWords(story);
      ctx.emit({ type: 'copy_saved', version: story.version, headline: words.headline.text, texts: words.texts.length, ...(ctx.branch ? { branch: ctx.branch } : {}) });
      const changes = w.storyline ? diffStoryline(w.storyline, story) : [];
      const text = [
        `Saved as version ${story.version}: ${story.slides.length} slides. Required words per slide, and what it holds: ${story.slides.map((x, i) => `${i + 1}: ${slideWords(story, x)} of ${wordLimit(x.job, platform)}`).join(', ')}.`,
        ...(changes.length ? [`Changed:\n${changeText(changes)}`] : []),
        ctx.stage === 'words'
          // Read as one list, titles show what they hide inside the slides. Once, and only while a correction still fits.
          ? !w.storyline && left >= 3
            ? `Now read only the titles, as a person who swipes:\n${story.slides.map((x, i) => `${i + 1}. ${x.title.text}`).join('\n')}\nThe cover promises: ${story.promise}\nIs there a title you would not say aloud to a friend, or a part of the promise that no slide keeps? ${samplesAsked(story)} Then correct exactly that and save once more. If not, write to the designer with message_designer now.`
            : 'Write to the designer with message_designer now.'
          : 'Now answer the designer with message_designer, and say what you changed and why.',
      ].join('\n\n');
      return { text, patch: { storyline: story, judged, unchecked, attempt: null } };
    },
  };
}

export function messageDesignerTool(): TeamTool<MessageArgs, ContentWork> {
  return {
    name: 'message_designer',
    description: 'Write to the designer. This ends your turn. The first time it hands over the storyline: the user reads it, then the designer starts; later it answers the designer\'s message. The storyline, its facts and the user\'s request are attached for you, so do not repeat them. Explain what the designer cannot see in them: what the carousel is really about, how one slide leads to the next, which slide matters most and why, what could be shown and what it would explain, what may be left out, and what must not be misunderstood. When you answer, say what you changed and why, or why you did not.',
    schema: MessageArgsSchema,
    label: () => 'Writing to the designer',
    run: async ({ message }, w, { left }) => {
      if (!w.storyline) return { text: 'Not sent: there is no saved storyline yet. Save it with save_storyline first.' };
      if (isThin(message) && !w.sentBack && left >= 0) {
        return { text: 'Not sent: this says too little for a colleague who was not there. Explain the situation, why you wrote it this way, what matters most and what you would show, then send it again.', patch: { sentBack: true } };
      }
      if (!message.trim()) return { text: 'Not sent: the message is empty.' };
      return { text: 'Sent.', patch: { message: message.trim() }, end: true };
    },
  };
}
