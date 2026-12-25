import { describeOp } from '@vb/ops';
import { assertFilled } from '../prompts/vars.ts';
import { AGENT_KEEP_IMAGES, AGENT_MAX_STEPS, AGENT_POLISH_STEPS, type CheckItem, type OpResult } from '@vb/schema';
import { commitDraft } from '../edit/commit.ts';
import { Draft, touchedPages } from '../edit/draft.ts';
import { netOps } from '../edit/netOps.ts';
import { BudgetExceededError } from '../models/budget.ts';
import type { CallCtx } from '../models/client.ts';
import type { AgentMessage, ImagePart, StepMessage } from '../models/client.ts';
import type { Runtime } from '../runtime.ts';
import { observe } from '../trace/langfuse.ts';
import { dataUri } from '../models/messages.ts';
import { agentTools, toolSpecs } from '../tools/registry.ts';
import type { LoopState } from '../tools/types.ts';
import { brandVars, onDemandSkillList, onDemandSkills } from '../skills/fill.ts';
import { chatVars, readBrief } from './context.ts';
import { buildRequestMessage, type AgentInput } from './context.ts';
import { changeEvent } from '../chat/conversations.ts';
import { shortArgs, shortResult, cut } from '../team/visible.ts';
import { trimImages } from './images.ts';
import { ReviewGate } from './reviewGate.ts';

export type { AgentInput } from './context.ts';
export type AgentResult = { reply: string; result: OpResult | null; stopped: 'done' | 'steps' | 'cost' | 'tool' };

const STEP_LIMIT_NOTE = 'Step limit reached. Reply to the user now: what you changed and what is still open.';

/** The chat agent: think, call tools against a working draft, look, repeat; then commit the draft once. */
export async function runAgent(rt: Runtime, input: AgentInput): Promise<AgentResult> {
  return observe('edit-post', 'agent', () => ({ input: { message: input.message, selection: input.selection, problems: input.problems?.map((p) => p.message) } }), async (o) => {
    const r = await editLoop(rt, input);
    o.update(() => ({ output: { reply: r.reply, stopped: r.stopped, applied: r.result?.applied ?? [], skipped: r.result?.skipped ?? [] } }));
    return r;
  });
}

async function editLoop(rt: Runtime, input: AgentInput): Promise<AgentResult> {
  const prompt = rt.prompts.load('chat_agent');
  const system = assertFilled(rt.prompts.fill(prompt.text, { ...brandVars(rt.brand), skillList: onDemandSkillList(rt), ...chatVars(rt) }), 'chat_agent prompt');
  const ctx: CallCtx = { runId: input.runId, projectId: input.projectId, node: 'chat_agent', promptVersion: prompt.version, budget: input.budget };
  const state: LoopState = {
    rt, projectId: input.projectId, runId: input.runId, message: input.message, platform: input.platform,
    draft: new Draft(rt, input.projectId, input.design), sink: input.sink, budget: input.budget, screenshots: 0, skipped: [], polishing: false, problems: input.problems ?? [],
    ...(input.pageId ? { pageId: input.pageId } : {}), ...(input.recentChat.at(-1)?.role === 'assistant' ? { lastReply: input.recentChat.at(-1)!.text } : {}),
  };
  const hasOnDemand = onDemandSkills(rt).length > 0;
  const tools = agentTools().filter((t) => hasOnDemand || t.name !== 'load_skill');
  const byName = new Map(tools.map((t) => [t.name as string, t]));
  const messages: AgentMessage[] = [{ role: 'user', text: buildRequestMessage(input, await readBrief(rt, input)), images: input.pictures?.map((p) => p.image) ?? [] }];
  let label: string | null = null;
  let steps = 0;
  let stepLimit = AGENT_MAX_STEPS;
  const gate = new ReviewGate(state);

  const ask = async (withTools: boolean): Promise<StepMessage | 'cost'> => {
    try {
      const { message } = await rt.models.step(ctx, { system, messages: trimImages(messages, AGENT_KEEP_IMAGES), tools: withTools ? toolSpecs(tools) : [], keepThought: true });
      // For people to read, as with the other two agents. The words of the answer itself come at the end.
      const call = message.toolCalls[0];
      const thinking = message.thought?.summary ?? '';
      if (call || thinking) {
        input.sink.emit({
          type: 'agent_step', agent: 'chat', callId: call?.id ?? `none-${messages.length}`, thinking, tool: call?.name ?? null,
          ...(call ? { args: shortArgs(call.args) } : {}), ...(call && message.text.trim() ? { text: cut(message.text.trim()) } : {}),
        });
      }
      return message;
    } catch (e) {
      if (e instanceof BudgetExceededError) return 'cost';
      throw e;
    }
  };

  const finish = async (reply: string, stopped: AgentResult['stopped']): Promise<AgentResult> => {
    let open: CheckItem[] = [];
    const committedBase = state.draft.base;
    const pendingOps = state.draft.ops;
    if (stopped === 'cost' && pendingOps.length) open = await state.draft.newErrors(touchedPages(state.draft.design, pendingOps));
    // Only the net change is saved and shown: a field polish set and then set back does not reach the card.
    const net = netOps(committedBase, pendingOps, gate.polishStart);
    const committed = await commitDraft(rt, state.draft, { label: label ?? 'Chat edit', ops: net.ops });
    const result = committed
      ? { ...committed, skipped: [...state.skipped, ...committed.skipped] }
      : state.skipped.length ? { version: committedBase.version, applied: [], skipped: [...state.skipped], entryId: null } : null;
    const polishFrom = committed && net.markAt !== null && committed.applied.length > net.markAt ? net.markAt : undefined;
    if (result) input.sink.emit(changeEvent(result, committed ? label ?? 'Chat edit' : 'Nothing changed', committedBase, polishFrom));
    if (stopped === 'cost') {
      reply = [
        'I stopped because this request reached its cost cap.',
        committed?.applied.length ? `Done:\n${committed.applied.map((op) => `- ${describeOp(op, committedBase)}`).join('\n')}` : '',
        open.length || gate.lastOpen.length
          ? `Still open:\n${[...open.map((i) => `- ${i.message}`), ...gate.lastOpen].join('\n')}` : '',
        gate.reviewed ? 'The design review was not finished: cost cap reached.' : '',
      ].filter(Boolean).join('\n\n');
    }
    // The agent's own words are not proof: what a fresh check still finds is said by code.
    if (gate.stillOpen.length && stopped !== 'cost') {
      reply = [reply.trim(), `Not fixed yet:\n${gate.stillOpen.map((c) => `- ${c.pageId}: ${c.message}`).join('\n')}`].filter(Boolean).join('\n\n');
    }
    if (gate.needsYou.length) reply = [reply.trim(), `Needs you:\n${gate.needsYou.join('\n')}`].filter(Boolean).join('\n\n');
    return { reply: reply.trim() || 'Done.', result: committed ? result : null, stopped };
  };

  for (;;) {
    const message = await ask(true);
    if (message === 'cost') return finish('', 'cost');
    messages.push({ role: 'assistant', text: message.text, toolCalls: message.toolCalls, ...(message.thought ? { thought: message.thought } : {}) });
    if (!message.toolCalls.length) {
      const out = await gate.check();
      if (out.kind === 'done') return finish(message.text, 'done');
      if (out.kind === 'skipped') return finish(`${message.text.trim()}\n\n${out.note}`, 'done');
      messages.push(out.message);
      if (out.kind === 'polish') { stepLimit = steps + AGENT_POLISH_STEPS; continue; }
      const last = await ask(false);
      if (last === 'cost') return finish('', 'cost');
      return finish(last.text, 'done');
    }

    const images: ImagePart[] = [];
    for (const call of message.toolCalls) {
      const tool = byName.get(call.name);
      const started = Date.now();
      let text: string;
      let ok = true;
      if (!tool) {
        input.sink.emit({ type: 'step_started', node: call.name || 'unknown' });
        text = `Unknown tool ${call.name}.`;
        ok = false;
      } else {
        const parsed = tool.schema.safeParse(call.args);
        input.sink.emit({ type: 'step_started', node: tool.name, ...(parsed.success ? { label: tool.label(parsed.data, state) } : {}) });
        if (!parsed.success) {
          const issue = parsed.error.issues[0];
          const problem = `Invalid arguments: ${issue ? `${issue.path.join('.') || '(root)'}: ${issue.message}` : 'invalid'}`;
          text = problem;
          ok = false;
          await observe(tool.name, 'tool', () => ({ input: call.args, output: problem, level: 'WARNING', statusMessage: problem, metadata: { toolCallId: call.id } }), async () => {});
        } else {
          const out = await observe(tool.name, 'tool', () => ({ input: parsed.data, metadata: { toolCallId: call.id } }), async (o) => {
            const r = await tool.run(parsed.data, state);
            o.update(() => ({ output: r.image ? { text: r.text, image: dataUri(r.image.png) } : r.text }));
            return r;
          });
          if (label === null) label = (parsed.data as { summary?: string }).summary || null;
          text = out.text;
          if (out.image) images.push(out.image);
          if (out.endTurn) {
            messages.push({ role: 'tool', toolCallId: call.id, text });
            input.sink.emit({ type: 'agent_tool_result', agent: 'chat', callId: call.id, tool: tool.name, text: shortResult(text), ok });
            input.sink.emit({ type: 'step_done', node: tool.name, ms: Date.now() - started });
            return finish(text, 'tool');
          }
        }
      }
      messages.push({ role: 'tool', toolCallId: call.id, text });
      input.sink.emit({ type: 'agent_tool_result', agent: 'chat', callId: call.id, tool: call.name || 'unknown', text: shortResult(text), ok });
      input.sink.emit({ type: 'step_done', node: tool?.name ?? (call.name || 'unknown'), ms: Date.now() - started });
      steps += 1;
    }
    for (const im of images) messages.push({ role: 'user', text: `Screenshot of ${im.caption}:`, images: [im] });

    if (steps >= stepLimit) {
      // Out of calls: the review still runs (and may grant a polish round) before the agent replies.
      const stopped = gate.polishing ? 'done' : 'steps';
      const out = await gate.check();
      if (out.kind === 'polish') { messages.push(out.message); stepLimit = steps + AGENT_POLISH_STEPS; continue; }
      messages.push(out.kind === 'final' ? out.message : { role: 'user', text: STEP_LIMIT_NOTE, images: [] });
      const last = await ask(false);
      if (last === 'cost') return finish('', 'cost');
      return finish(out.kind === 'skipped' ? `${last.text.trim()}\n\n${out.note}` : last.text, stopped);
    }
  }
}
