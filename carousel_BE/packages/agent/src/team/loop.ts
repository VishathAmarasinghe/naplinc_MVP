import { Annotation, END, interrupt, isGraphBubbleUp, START, StateGraph, type LangGraphRunnableConfig } from '@langchain/langgraph';
import type { z } from 'zod';
import { AGENT_KEEP_IMAGES, type CostEntry, type RunEvent } from '@vb/schema';
import type { InterruptValue } from '../graph/interrupts.ts';
import { stopIfAsked, wrapUpAsked } from '../graph/stop.ts';
import { BudgetExceededError, type RunBudget } from '../models/budget.ts';
import type { Runtime } from '../runtime.ts';
import { observe } from '../trace/langfuse.ts';
import { lastReceived, loadTalk, type ImageRef, type TalkMessage } from './history.ts';
import { cut, shortArgs, shortResult, sideOf } from './visible.ts';

/**
 * One agent's turn (visual-builder/docs/two-agent-plan.md B3): a small graph that thinks (one paid call) and acts (one tool) until a tool
 * ends the turn, or the steps or the money run out. The two are separate steps because a saved step is never repeated: a
 * pause or a crash in a tool does not pay for the same thought twice.
 */

export type ToolAnswer<W> = {
  /** What the agent reads. */
  text: string;
  /** What changes in the agent's working data. */
  patch?: Partial<W>;
  images?: ImageRef[];
  /** The turn is over. */
  end?: boolean;
  /** For the trace only: fields of the tool's observation that Langfuse can filter and count on. */
  metadata?: Record<string, string | number | boolean | string[]>;
};

export type TeamTool<A, W> = {
  name: string; description: string; schema: z.ZodType<A>;
  label(args: A): string;
  /**
   * What to ask the user before the tool runs, or null. It must not do anything but look: a paused step starts again from
   * its beginning, so this runs twice.
   */
  pause?(args: A, work: W): InterruptValue | null;
  /** `resume`: the user's answer, when `pause` asked. `budget`: what the tool pays for is written there. */
  run(args: A, work: W, at: { callId: string; budget: RunBudget; resume?: unknown; /** Steps after this one; below 0 in the `final` step. */ left: number }): Promise<ToolAnswer<W>>;
};

export type AgentTurn<W extends object> = {
  rt: Runtime; projectId: string; runId: string; budget: RunBudget; emit(e: RunEvent): void;
  /** Its name in Langfuse, and its step in models.json. */
  agent: string; node: string; branch?: string;
  system: string; promptVersion: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  tools: TeamTool<any, W>[];
  maxSteps: number;
  /** What to do when only a step or two is left, and when the agent answered without using a tool. */
  lastSteps: string; noTool: string;
  /** After `ms` the agent reads `text` and has `steps` left. Counted from the start of this process's part of the turn. */
  time?: { ms: number; steps: number; text: string };
  /** The step that must not be missing: when the steps are used up and it is `needed`, the agent gets one more, with this tool only. */
  final?: { tool: string; needed(work: W): boolean; text: string };
  /** What it sent, for the trace. */
  sent(work: W): unknown;
  /** The user may end this turn with "Stop and keep this" (the polish): it then ends before its next AI call. */
  userCanEnd?: boolean;
};
/** `user`: the user ended it (see userCanEnd). */
export type TurnStop = 'done' | 'steps' | 'time' | 'cost' | 'user';
/** `steps`: tool calls of this turn, also those before a pause or a crash. */
export type TurnResult<W> = { talk: TalkMessage[]; work: W; stopped: TurnStop; costs: CostEntry[]; steps: number; /** Milliseconds spent on failed tries and waiting for the connection: not the agent's working time. */ waited: number };

const append = <T>() => Annotation<T[]>({ reducer: (a, b) => a.concat(b), default: () => [] });

function loopGraph<W extends object>(t: AgentTurn<W>) {
  const LoopState = Annotation.Root({
    talk: append<TalkMessage>(),
    work: Annotation<Partial<W>, Partial<W>>({ reducer: (a, b) => ({ ...a, ...b }), default: () => ({}) }),
    steps: Annotation<number>(),
    /** Steps taken since the time was up. */
    late: Annotation<number>(),
    stopped: Annotation<TurnStop | null>(),
    // Kept here and not on the outer step: a pause throws that step away, with everything it had counted.
    costs: append<CostEntry>(),
  });
  type State = typeof LoopState.State;
  // Moved forward by what was lost on failed tries, so an outage does not use up the agent's time.
  let began = Date.now();
  let waited = 0;
  const byName = new Map(t.tools.map((x) => [x.name, x]));
  const side = sideOf(t.agent);
  const where = t.branch ? { branch: t.branch } : {};

  const think = async (s: State): Promise<Partial<State>> => {
    // Before the call: a stopped run pays for nothing more (see graph/stop.ts).
    stopIfAsked(t.runId);
    if (t.userCanEnd && wrapUpAsked(t.runId)) return { stopped: 'user' };
    const budget = t.budget.scope();
    try {
      const messages = await loadTalk(t.rt.store, t.projectId, s.talk, AGENT_KEEP_IMAGES);
      const asked = Date.now();
      const { message, cost } = await t.rt.models.step(
        { runId: t.runId, projectId: t.projectId, node: t.node, ...(t.branch ? { branch: t.branch } : {}), promptVersion: t.promptVersion, budget },
        { system: t.system, messages, tools: t.tools.filter((x) => s.steps < t.maxSteps || x.name === t.final?.tool).map(({ name, description, schema }) => ({ name, description, schema })), keepThought: true },
      );
      const lost = Math.max(0, Date.now() - asked - cost.ms);
      began += lost;
      waited += lost;
      // What people follow in the app: the thinking and the choice, before the tool runs.
      const call = message.toolCalls[0];
      t.emit({
        type: 'agent_step', agent: side, ...where, callId: call?.id ?? `none-${s.talk.length}`, thinking: message.thought?.summary ?? '', tool: call?.name ?? null,
        ...(call ? { args: shortArgs(call.args) } : {}), ...(message.text.trim() ? { text: cut(message.text.trim()) } : {}),
      });
      return { talk: [{ role: 'assistant', ...message }], costs: budget.entries };
    } catch (err) {
      if (err instanceof BudgetExceededError) return { stopped: 'cost', costs: budget.entries };
      throw err;
    }
  };

  /** Checks the arguments, asks the user when the tool wants to, and runs it. */
  const useTool = async (call: { id: string; name: string; args: unknown }, work: W, budget: RunBudget, left: number): Promise<ToolAnswer<W>> => {
    const tool = byName.get(call.name);
    const refuse = async (problem: string): Promise<ToolAnswer<W>> => {
      await observe(call.name || 'unknown-tool', 'tool', () => ({ input: call.args, output: problem, level: 'WARNING', statusMessage: problem, metadata: { toolCallId: call.id } }), async () => {});
      t.emit({ type: 'agent_tool_result', agent: side, ...where, callId: call.id, tool: call.name || 'unknown-tool', text: shortResult(problem), ok: false });
      return { text: problem };
    };
    if (!tool) return refuse(`There is no tool "${call.name}". Your tools: ${[...byName.keys()].join(', ')}.`);
    const parsed = tool.schema.safeParse(call.args);
    if (!parsed.success) return refuse(`The arguments do not fit: ${parsed.error.issues.slice(0, 5).map((i) => `${i.path.join('.') || '(all)'}: ${i.message}`).join('; ')}. Call ${tool.name} again with all fields.`);
    const args: unknown = parsed.data;
    // First thing, before any event, file or cost, and outside the try below: interrupt() works by throwing.
    const question = tool.pause?.(args, work) ?? null;
    const resume: unknown = question ? interrupt(question) : undefined;
    const started = Date.now();
    t.emit({ type: 'step_started', node: tool.name, ...(t.branch ? { branch: t.branch } : {}), label: tool.label(args) });
    try {
      const metadata = { toolCallId: call.id, ...(t.branch ? { concept: t.branch } : {}) };
      return await observe(tool.name, 'tool', () => ({ input: args, metadata }), async (o) => {
        const answer = await tool.run(args, work, { callId: call.id, budget, resume, left });
        o.update(() => ({ output: answer.text, ...(answer.metadata ? { metadata: { ...metadata, ...answer.metadata } } : {}) }));
        t.emit({ type: 'agent_tool_result', agent: side, ...where, callId: call.id, tool: tool.name, text: shortResult(answer.text), ok: true });
        return answer;
      });
    } catch (err) {
      if (isGraphBubbleUp(err) || err instanceof BudgetExceededError) throw err;
      console.error(`[${t.agent}] ${tool.name}`, err);
      const failed = `${tool.name} failed: ${err instanceof Error ? err.message : String(err)}`;
      t.emit({ type: 'agent_tool_result', agent: side, ...where, callId: call.id, tool: tool.name, text: shortResult(failed), ok: false });
      return { text: failed };
    } finally {
      t.emit({ type: 'step_done', node: tool.name, ...(t.branch ? { branch: t.branch } : {}), ms: Date.now() - started });
    }
  };

  const act = async (s: State): Promise<Partial<State>> => {
    const last = s.talk.at(-1);
    const calls = last?.role === 'assistant' ? last.toolCalls : [];
    const steps = s.steps + 1;
    const left = t.maxSteps - steps;
    // Read after the tool has run: drawing and checking a page takes seconds.
    const ending = (work: W): { over: Partial<State>; hint: string } => {
      const late = t.time && Date.now() - began >= t.time.ms ? s.late + 1 : 0;
      const lateLeft = late ? t.time!.steps - (late - 1) : Infinity;
      const rest = Math.min(left, lateLeft);
      if (left === 0 && t.final?.needed(work)) return { over: { late }, hint: `\n\n${t.final.text}` };
      if (rest <= 0) return { over: { stopped: left <= 0 ? 'steps' : 'time', late }, hint: '' };
      const count = `${rest} step${rest === 1 ? '' : 's'} left.`;
      return { over: { late }, hint: late ? `\n\n${t.time!.text} ${count}` : rest <= 2 ? `\n\n${count} ${t.lastSteps}` : '' };
    };
    if (!calls.length) { const { over, hint } = ending(s.work as W); return { talk: [{ role: 'user', text: t.noTool + hint }], steps, ...over }; }
    const budget = t.budget.scope();
    // The steps the agent really has: after the time is up, only the late ones. A tool plans with them (a hard look needs two).
    const late = t.time && Date.now() - began >= t.time.ms ? s.late + 1 : 0;
    const usable = Math.min(left, late ? t.time!.steps - (late - 1) : Infinity); // counted as in ending(): the steps after this one
    let answer: ToolAnswer<W>;
    try {
      answer = await useTool(calls[0]!, s.work as W, budget, usable);
    } catch (err) {
      if (!(err instanceof BudgetExceededError)) throw err;
      return { talk: calls.map((c) => ({ role: 'tool', toolCallId: c.id, text: 'Stopped: this run reached its cost cap.' })), steps, stopped: 'cost', costs: budget.entries };
    }
    const { over, hint } = ending({ ...s.work, ...answer.patch } as W);
    const talk: TalkMessage[] = [
      { role: 'tool', toolCallId: calls[0]!.id, text: answer.text + (answer.end ? '' : hint) },
      // Every call needs an answer in the history, also one that did not run.
      ...calls.slice(1).map((c): TalkMessage => ({ role: 'tool', toolCallId: c.id, text: 'Not run: one tool at a time. Call it again if you still need it.' })),
      ...(answer.images?.length ? [{ role: 'user' as const, text: 'What the tool gave back:', images: answer.images }] : []),
    ];
    return { talk, steps, costs: budget.entries, ...(answer.patch ? { work: answer.patch } : {}), ...(answer.end ? { stopped: 'done' as const } : over) };
  };

  // No checkpointer option: it uses the one of the run it is called in, so a turn continues where it stopped.
  const graph = new StateGraph(LoopState)
    .addNode('think', think)
    .addNode('act', act)
    .addEdge(START, 'think')
    .addConditionalEdges('think', (s) => (s.stopped ? END : 'act'), ['act', END])
    .addConditionalEdges('act', (s) => (s.stopped ? END : 'think'), ['think', END])
    .compile();
  return { graph, waited: () => waited };
}

/** Runs one turn on a conversation that ends with what the agent received. Call it before anything else in a graph node. */
export async function agentTurn<W extends object>(t: AgentTurn<W>, start: { talk: TalkMessage[]; work: W }, config: LangGraphRunnableConfig): Promise<TurnResult<W>> {
  return observe(t.agent, 'agent', () => ({ input: lastReceived(start.talk), ...(t.branch ? { metadata: { concept: t.branch } } : {}) }), async (o) => {
    const loop = loopGraph(t);
    const out = await loop.graph.invoke({ talk: start.talk, work: start.work, steps: 0, late: 0, stopped: null, costs: [] }, { ...config, recursionLimit: 2 * t.maxSteps + 7 });
    const work = out.work as W;
    const stopped = out.stopped ?? 'steps';
    o.update(() => ({ output: t.sent(work) ?? `(no message: stopped at the ${stopped === 'cost' ? 'cost cap' : `${stopped === 'time' ? 'time' : 'step'} limit`})`, metadata: { stopped, steps: out.steps } }));
    return { talk: out.talk, work, stopped, costs: out.costs, steps: out.steps, waited: loop.waited() };
  });
}
