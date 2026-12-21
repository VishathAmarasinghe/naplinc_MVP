import type { LangGraphRunnableConfig } from '@langchain/langgraph';
import { TEAM_LIMITS, type TeamMessage } from '@vb/schema';
import { BudgetExceededError, type RunBudget } from '../../models/budget.ts';
import { assertFilled, platformFor } from '../../prompts/vars.ts';
import { diffCopy } from '../copy.ts';
import { agentTurn } from '../loop.ts';
import { firstContentMessage } from '../messages.ts';
import type { TeamState, TeamUpdate } from '../state.ts';
import { saveFactsTool } from './facts.ts';
import { askUserTool, readSourceTool } from './sources.ts';
import type { ContentCtx, ContentWork } from './state.ts';
import { messageDesignerTool, saveCopyTool } from './words.ts';

export const contentTools = (ctx: ContentCtx) => [readSourceTool(ctx), saveFactsTool(ctx), askUserTool(ctx), saveCopyTool(ctx), messageDesignerTool()];

export function contentSystem(rt: ContentCtx['rt'], platform: string | undefined): { text: string; version: string } {
  const prompt = rt.prompts.load('content_agent');
  return { text: assertFilled(rt.prompts.fill(prompt.text, { platform: platformFor(rt, platform).name, voice: rt.brand.voice }), 'content_agent prompt'), version: prompt.version };
}

/**
 * One turn of the content agent: from the input to the words, or from the user's comment to the changed words. Its
 * conversation ends with what it must answer. When its steps run out before a save, the best refused words go to the
 * user with what is wrong with them; when it saved but wrote no message, code writes a plain one.
 */
export async function contentTurn(ctx: ContentCtx, s: TeamState, budget: RunBudget, config: LangGraphRunnableConfig): Promise<TeamUpdate> {
  const first = !s.contentTalk.length;
  const system = contentSystem(ctx.rt, ctx.input.platform);
  const work: ContentWork = {
    sources: s.sources, facts: s.facts, conflicts: s.conflicts, dropped: s.dropped, copy: s.copy ?? null, attempt: null, unchecked: [],
    judged: s.judged ?? {}, questions: s.questions ?? 0, sentBack: false, message: null,
  };
  const out = await agentTurn<ContentWork>({
    rt: ctx.rt, projectId: ctx.projectId, runId: ctx.runId, budget, emit: ctx.emit,
    agent: 'content-agent', node: 'content_agent', system: system.text, promptVersion: system.version, tools: contentTools(ctx),
    maxSteps: first ? TEAM_LIMITS.contentFirstSteps : TEAM_LIMITS.contentReplySteps,
    lastSteps: 'Save the words if they are not saved, then write to the designer.',
    noTool: 'That reached nobody: you work through your tools. To hand over, save the words and write to the designer with message_designer.',
    sent: (w) => w.message,
  }, { talk: first ? [{ role: 'user', text: firstContentMessage(ctx.input, s.sources, platformFor(ctx.rt, ctx.input.platform)) }] : s.contentTalk, work }, config);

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
