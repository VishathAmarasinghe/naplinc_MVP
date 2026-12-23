import type { LangGraphRunnableConfig } from '@langchain/langgraph';
import { COPY_LIMITS, DEFAULT_SLIDES, HEADLINE_MAX_WORDS, INNER_JOBS, MAX_PAGES, MIN_SLIDES, RESEARCH_LIMITS, SLIDE_LIMITS, STORYLINE_LIMITS, TEAM_LIMITS, type TeamMessage } from '@vb/schema';
import { BudgetExceededError, type RunBudget } from '../../models/budget.ts';
import { assertFilled, platformFor } from '../../prompts/vars.ts';
import { diffStoryline } from '../storyline.ts';
import { researchTool } from './research.ts';
import type { TalkMessage } from '../history.ts';
import { agentTurn, type AgentTurn, type TurnResult } from '../loop.ts';
import { firstContentMessage } from '../messages.ts';
import type { TeamState, TeamUpdate } from '../state.ts';
import { saveFactsTool } from './facts.ts';
import { askUserTool, readSourceTool } from './sources.ts';
import type { ContentCtx, ContentData, ContentWork } from './state.ts';
import { messageDesignerTool, saveStorylineTool } from './words.ts';

/** Whether this run searches the web: the user can switch it off, and it needs a key. */
export const mayResearch = (ctx: Pick<ContentCtx, 'rt' | 'input'>) => ctx.rt.models.canSearch && ctx.input.research !== 'off';
export const contentTools = (ctx: ContentCtx) => [
  readSourceTool(ctx), ...(mayResearch(ctx) ? [researchTool(ctx)] : []), saveFactsTool(ctx), askUserTool(ctx), saveStorylineTool(ctx), messageDesignerTool(),
];

/** The numbers in the prompt are the ones code checks. */
const LIMITS = {
  minSlides: MIN_SLIDES, maxSlides: MAX_PAGES, defaultSlides: DEFAULT_SLIDES, titleWords: HEADLINE_MAX_WORDS, labelWords: COPY_LIMITS.labelWords, sourceWords: COPY_LIMITS.sourceWords, coverOptions: STORYLINE_LIMITS.coverOptions,
  coverWords: SLIDE_LIMITS.cover.words, closingWords: SLIDE_LIMITS.closing.words, innerWords: INNER_JOBS.map((j) => `${j} ${SLIDE_LIMITS[j].words}`).join(', '),
  questionsPerCall: RESEARCH_LIMITS.questionsPerCall, userQuestions: TEAM_LIMITS.questionsBeforeDrafts,
};
const VALUES = Object.fromEntries(Object.entries(LIMITS).map(([k, v]) => [k, String(v)]));

export function contentSystem(rt: ContentCtx['rt'], platform: string | undefined): { text: string; version: string } {
  const prompt = rt.prompts.load('content_agent');
  return { text: assertFilled(rt.prompts.fill(prompt.text, { ...VALUES, platform: platformFor(rt, platform).name, voice: rt.brand.voice }), 'content_agent prompt'), version: prompt.version };
}

const NO_TOOL = 'That reached nobody: you work through your tools. To hand over, save the storyline and write to the designer with message_designer.';

/** How a letter starts that code had to write. */
export const NO_LETTER = '(The content agent ran out of steps before it could write.';

/** One turn of the content agent on a conversation that ends with what it must answer. The same prompt and tools in every stage. */
function contentLoop(ctx: ContentCtx, data: ContentData, talk: TalkMessage[], at: Pick<AgentTurn<ContentWork>, 'maxSteps' | 'lastSteps' | 'budget' | 'final'>, config: LangGraphRunnableConfig): Promise<TurnResult<ContentWork>> {
  const system = contentSystem(ctx.rt, ctx.input.platform);
  const work: ContentWork = { ...data, attempt: null, unchecked: [], sentBack: false, message: null };
  return agentTurn<ContentWork>({
    rt: ctx.rt, projectId: ctx.projectId, runId: ctx.runId, budget: at.budget, emit: ctx.emit, ...(ctx.branch ? { branch: ctx.branch } : {}),
    agent: 'content-agent', node: 'content_agent', system: system.text, promptVersion: system.version, tools: contentTools(ctx),
    maxSteps: at.maxSteps, lastSteps: at.lastSteps, ...(at.final ? { final: at.final } : {}), noTool: NO_TOOL, sent: (w) => w.message,
  }, { talk, work }, config);
}

const dataOf = (w: ContentWork): ContentData => ({
  sources: w.sources, facts: w.facts, conflicts: w.conflicts, dropped: w.dropped, storyline: w.storyline, searched: w.searched, found: w.found, judged: w.judged, questions: w.questions, pendingQuestion: w.pendingQuestion,
});

/**
 * One turn of the content agent: from the input to the storyline, or from the user's comment to the changed one. Its
 * conversation ends with what it must answer. When its steps run out before a save, the best refused words go to the
 * user with what is wrong with them; when it saved but wrote no message, code writes a plain one.
 */
export async function contentTurn(ctx: ContentCtx, s: TeamState, budget: RunBudget, config: LangGraphRunnableConfig): Promise<TeamUpdate> {
  const first = !s.contentTalk.length;
  const data: ContentData = {
    sources: s.sources, facts: s.facts, conflicts: s.conflicts, dropped: s.dropped, storyline: s.storyline ?? null, searched: s.searched ?? 0, found: s.found ?? [], judged: s.judged ?? {}, questions: s.questions ?? 0, pendingQuestion: null,
  };
  const talk: TalkMessage[] = first ? [{ role: 'user', text: firstContentMessage(ctx.input, s.sources, platformFor(ctx.rt, ctx.input.platform), mayResearch(ctx)) }] : s.contentTalk;
  const out = await contentLoop(ctx, data, talk, {
    maxSteps: first ? TEAM_LIMITS.contentFirstSteps : TEAM_LIMITS.contentReplySteps, lastSteps: 'Save the storyline if it is not saved, then write to the designer.', budget,
    // Good words without the thinking behind them are half a handover, so the letter does not depend on how many steps the research took.
    final: { tool: 'message_designer', needed: (w) => !!w.storyline && !w.message, text: 'The storyline is saved and your other steps are used up. Write to the designer with message_designer now.' },
  }, config);

  const w = out.work;
  const storyline = w.storyline ?? w.attempt?.storyline;
  if (!storyline) {
    if (out.stopped === 'cost') throw new BudgetExceededError('The run reached its cost cap before the storyline was written');
    throw new Error(`The content agent did not finish the storyline in ${TEAM_LIMITS.contentFirstSteps} steps`);
  }
  const open = [
    // Refused words after a save mean the last change is not in the words the user sees.
    ...(w.attempt ? w.attempt.problems.map((p) => (w.storyline ? `The last change could not be saved. ${p}` : p)) : []),
    ...(w.unchecked.length ? [`Not checked against the facts, because the check gave no answer: ${w.unchecked.join(', ')}.`] : []),
  ];
  const message: TeamMessage = {
    id: `m${s.messages.length + 1}`, from: 'content', to: 'design', replyTo: null,
    text: w.message ?? `${NO_LETTER} This is what it noted with the storyline.) The message of the carousel: ${storyline.coreMessage} The angle: ${storyline.angle} What matters most: ${storyline.priorities}`,
  };
  ctx.emit({ type: 'agent_message', message });
  return {
    sources: w.sources, facts: w.facts, conflicts: w.conflicts, dropped: w.dropped, judged: w.judged, questions: w.questions,
    storyline, searched: w.searched, found: w.found, copyOpen: open, copyChanges: s.storyline ? diffStoryline(s.storyline, storyline) : [], contentTalk: out.talk, messages: [...s.messages, message], costs: out.costs,
  };
}

/** What the content agent's answer to the designer left behind. `message` is null when it wrote none. */
export type ContentReply = { talk: TalkMessage[]; data: ContentData; message: string | null; stopped: TurnResult<ContentWork>['stopped']; costs: TurnResult<ContentWork>['costs']; open: string[] };

/**
 * The content agent answers the designer inside a draft or a polish. Its conversation ends with the designer's message as
 * delivered by code. Words it saves are this draft's own; refused words are not used.
 */
export async function contentReply(ctx: ContentCtx, data: ContentData, talk: TalkMessage[], budget: RunBudget, config: LangGraphRunnableConfig): Promise<ContentReply> {
  const out = await contentLoop(ctx, data, talk, {
    maxSteps: TEAM_LIMITS.contentReplySteps, lastSteps: 'If you changed the words, save the storyline; then answer the designer with message_designer.', budget,
  }, config);
  const w = out.work;
  const open = w.attempt ? w.attempt.problems.map((p) => `Refused, so not in the words: ${p}`) : [];
  return { talk: out.talk, data: dataOf(w), message: w.message, stopped: out.stopped, costs: out.costs, open };
}
