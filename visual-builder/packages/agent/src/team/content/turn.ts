import type { LangGraphRunnableConfig } from '@langchain/langgraph';
import { TEAM_LIMITS, type TeamMessage } from '@vb/schema';
import { BudgetExceededError, type RunBudget } from '../../models/budget.ts';
import { assertFilled, platformFor } from '../../prompts/vars.ts';
import { diffCopy } from '../copy.ts';
import type { TalkMessage } from '../history.ts';
import { agentTurn, type TurnResult } from '../loop.ts';
import { firstContentMessage } from '../messages.ts';
import type { TeamState, TeamUpdate } from '../state.ts';
import { saveFactsTool } from './facts.ts';
import { askUserTool, readSourceTool } from './sources.ts';
import type { ContentCtx, ContentData, ContentWork } from './state.ts';
import { messageDesignerTool, saveCopyTool } from './words.ts';

export const contentTools = (ctx: ContentCtx) => [readSourceTool(ctx), saveFactsTool(ctx), askUserTool(ctx), saveCopyTool(ctx), messageDesignerTool()];

export function contentSystem(rt: ContentCtx['rt'], platform: string | undefined): { text: string; version: string } {
  const prompt = rt.prompts.load('content_agent');
  return { text: assertFilled(rt.prompts.fill(prompt.text, { platform: platformFor(rt, platform).name, voice: rt.brand.voice }), 'content_agent prompt'), version: prompt.version };
}

const NO_TOOL = 'That reached nobody: you work through your tools. To hand over, save the words and write to the designer with message_designer.';

/** One turn of the content agent on a conversation that ends with what it must answer. The same prompt and tools in every stage. */
function contentLoop(ctx: ContentCtx, data: ContentData, talk: TalkMessage[], at: { maxSteps: number; lastSteps: string; budget: RunBudget }, config: LangGraphRunnableConfig): Promise<TurnResult<ContentWork>> {
  const system = contentSystem(ctx.rt, ctx.input.platform);
  const work: ContentWork = { ...data, attempt: null, unchecked: [], sentBack: false, message: null };
  return agentTurn<ContentWork>({
    rt: ctx.rt, projectId: ctx.projectId, runId: ctx.runId, budget: at.budget, emit: ctx.emit, ...(ctx.branch ? { branch: ctx.branch } : {}),
    agent: 'content-agent', node: 'content_agent', system: system.text, promptVersion: system.version, tools: contentTools(ctx),
    maxSteps: at.maxSteps, lastSteps: at.lastSteps, noTool: NO_TOOL, sent: (w) => w.message,
  }, { talk, work }, config);
}

const dataOf = (w: ContentWork): ContentData => ({
  sources: w.sources, facts: w.facts, conflicts: w.conflicts, dropped: w.dropped, copy: w.copy, judged: w.judged, questions: w.questions, pendingQuestion: w.pendingQuestion,
});

/**
 * One turn of the content agent: from the input to the words, or from the user's comment to the changed words. Its
 * conversation ends with what it must answer. When its steps run out before a save, the best refused words go to the
 * user with what is wrong with them; when it saved but wrote no message, code writes a plain one.
 */
export async function contentTurn(ctx: ContentCtx, s: TeamState, budget: RunBudget, config: LangGraphRunnableConfig): Promise<TeamUpdate> {
  const first = !s.contentTalk.length;
  const data: ContentData = {
    sources: s.sources, facts: s.facts, conflicts: s.conflicts, dropped: s.dropped, copy: s.copy ?? null, judged: s.judged ?? {}, questions: s.questions ?? 0, pendingQuestion: null,
  };
  const talk: TalkMessage[] = first ? [{ role: 'user', text: firstContentMessage(ctx.input, s.sources, platformFor(ctx.rt, ctx.input.platform)) }] : s.contentTalk;
  const out = await contentLoop(ctx, data, talk, {
    maxSteps: first ? TEAM_LIMITS.contentFirstSteps : TEAM_LIMITS.contentReplySteps, lastSteps: 'Save the words if they are not saved, then write to the designer.', budget,
  }, config);

  const w = out.work;
  const copy = w.copy ?? w.attempt?.copy;
  if (!copy) {
    if (out.stopped === 'cost') throw new BudgetExceededError('The run reached its cost cap before the words were written');
    throw new Error(`The content agent did not finish the words in ${TEAM_LIMITS.contentFirstSteps} steps`);
  }
  const open = [
    // Refused words after a save mean the last change is not in the words the user sees.
    ...(w.attempt ? w.attempt.problems.map((p) => (w.copy ? `The last change could not be saved. ${p}` : p)) : []),
    ...(w.unchecked.length ? [`Not checked against the facts, because the check gave no answer: ${w.unchecked.join(', ')}.`] : []),
  ];
  const message: TeamMessage = {
    id: `m${s.messages.length + 1}`, from: 'content', to: 'design', replyTo: null,
    text: w.message ?? `(The content agent ran out of steps before it could write. This is what it noted with the words.) The message of the post: ${copy.coreMessage} The angle: ${copy.angle} What matters most: ${copy.priorities}`,
  };
  ctx.emit({ type: 'agent_message', message });
  return {
    sources: w.sources, facts: w.facts, conflicts: w.conflicts, dropped: w.dropped, judged: w.judged, questions: w.questions,
    copy, copyOpen: open, copyChanges: s.copy ? diffCopy(s.copy, copy) : [], contentTalk: out.talk, messages: [...s.messages, message], costs: out.costs,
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
    maxSteps: TEAM_LIMITS.contentReplySteps, lastSteps: 'If you changed the words, save them; then answer the designer with message_designer.', budget,
  }, config);
  const w = out.work;
  const open = w.attempt ? w.attempt.problems.map((p) => `Refused, so not in the words: ${p}`) : [];
  return { talk: out.talk, data: dataOf(w), message: w.message, stopped: out.stopped, costs: out.costs, open };
}
