import { COST_CAP_USD, type CheckItem, type Design } from '@vb/schema';
import { withProjectLock } from '@vb/store';
import { runAgent } from '../agent/runAgent.ts';
import { Draft } from '../edit/draft.ts';
import { ModelUnavailableError, RunBudget } from '../models/budget.ts';
import { claimCheck, claimNote } from '../nodes/claimCheck.ts';
import { claimsKey } from '../nodes/claimTexts.ts';
import { mayNameProblem, measuredProblems, namedProblems, problemLine } from '../review/problems.ts';
import { projectRuntime } from '../look.ts';
import type { Runtime } from '../runtime.ts';
import { observe, observeRun } from '../trace/langfuse.ts';
import { stepName } from '../trace/names.ts';
import { agentTools } from '../tools/registry.ts';
import type { EventSink, LoopState } from '../tools/types.ts';
import { activeRun, ResumeError, resumeRun, type ResumeValue } from '../graph/runs.ts';
import { OutOfCreditsError } from '../graph/stop.ts';
import { BUSY_REPLY, replyForRun } from '../tools/generate.ts';
import { runLogSink, writeRunMetrics } from '../metrics/metrics.ts';
import { appendChat, readChat } from './chatLog.ts';
import { pickFromText } from './pickText.ts';
import { shortcut, type ChatInput } from './shortcuts.ts';

export type { ChatInput } from './shortcuts.ts';

const SELECT_FIRST = 'Select a part on the canvas first, then ask again.';
const NOT_YET = "That isn't available yet in this prototype.";

const SUMMARY_LINES = 10;

/** Counts, then the first problems as `id · name · problem · measured`. */
function checkSummary(items: CheckItem[]): string {
  if (!items.length) return 'No layout problems.';
  const errors = items.filter((i) => i.severity === 'error').length;
  return [`${errors} errors, ${items.length - errors} warnings.`, ...items.slice(0, SUMMARY_LINES).map((i) => `${i.pageId}: ${problemLine(i)}`)].join('\n');
}

/**
 * The measured problems this message is about, and a fresh check of the design. Only measured when the user picked a
 * problem in the app or the words could name one.
 */
async function problemsFor(rt: Runtime, input: ChatInput, design: Design): Promise<{ problems: CheckItem[]; summary: string | null }> {
  if (!input.problems?.length && !mayNameProblem(input.message)) return { problems: [], summary: await lastCheckSummary(rt, input.projectId) };
  const items = await measuredProblems(rt, input.projectId, design);
  return { problems: namedProblems(input.message, items, { picked: input.problems, design, selection: input.selection?.nodeId ?? null }), summary: checkSummary(items) };
}

async function lastCheckSummary(rt: Runtime, projectId: string): Promise<string | null> {
  const buf = await rt.store.readProjectFile(projectId, 'checks/latest.json');
  if (!buf) return null;
  try {
    const report = JSON.parse(buf.toString('utf8')) as { pages?: { items: CheckItem[] }[] };
    return checkSummary((report.pages ?? []).flatMap((p) => p.items));
  } catch {
    return null;
  }
}

/** After an edit that changed words (or their fact marks): the claim check, and what it wants the user to look at. */
async function checkWords(rt: Runtime, input: ChatInput, before: Design, budget: RunBudget, sink: EventSink): Promise<string | null> {
  const design = await rt.store.loadDesign(input.projectId);
  if (claimsKey(design) === claimsKey(before)) return null;
  const started = Date.now();
  sink.emit({ type: 'step_started', node: 'claim_check', label: 'Checking the words' });
  const { report } = await observe(...stepName('claim_check'), () => ({ input: { message: input.message } }), async (o) => {
    const r = await claimCheck(rt, { projectId: input.projectId, runId: input.runId, design, budget });
    o.update(() => ({ output: r.report }));
    return r;
  });
  sink.emit({ type: 'step_done', node: 'claim_check', label: 'Checking the words', ms: Date.now() - started });
  return claimNote(report);
}

const PICK_REPLY = 'Three looks are waiting. Say which one you like ("look 2"), mix two ("the cover of 1 with the slides of 3"), or ask for "three more". You can change anything once the carousel is made.';

async function pickInChat(rt: Runtime, runId: string, choice: ResumeValue, projectId: string, sink: EventSink): Promise<string> {
  try {
    const { status } = await resumeRun(rt, runId, choice, sink);
    return await replyForRun(rt, projectId, runId, status);
  } catch (e) {
    if (e instanceof ResumeError) return `That look cannot be used. ${PICK_REPLY}`;
    throw e;
  }
}

/** Split a reply into small chunks for message_delta events. */
const chunks = (text: string) => text.match(/[\s\S]{1,80}(\s|$)|[\s\S]{1,80}/g) ?? [text];

/** One chat message: shortcuts or the agent loop, then the reply, cost and done. Errors become a friendly error event. */
export async function handleChatMessage(rt: Runtime, input: ChatInput, sink: EventSink): Promise<void> {
  const scope = { projectId: input.projectId, runId: input.runId, tags: ['chat'] };
  await observeRun('answer-message', 'span', scope, () => ({ input: input.message, metadata: { selection: input.selection, platform: input.platform } }), async (o) => {
    const { reply, error } = await answerMessage(rt, input, sink);
    o.update(() => (error ? { level: 'ERROR', statusMessage: error } : { output: reply }));
  });
}

async function answerMessage(rt: Runtime, input: ChatInput, sink: EventSink): Promise<{ reply?: string; error?: string }> {
  // The chat's own events are logged for runs/<id>/metrics.json; a generation run it answers logs its own.
  const out = runLogSink(rt.store, input.projectId, input.runId, sink);
  const startedAt = new Date().toISOString();
  out.mark({ type: 'run_status', status: 'running' });
  let failed = false;
  const answer: { reply?: string; error?: string } = {};
  const budget = new RunBudget(COST_CAP_USD);
  try {
    const recentChat = (await readChat(rt.store, input.projectId)).slice(-6).map((m) => ({ role: m.role, text: m.text }));
    await appendChat(rt.store, input.projectId, { role: 'user', text: input.message, runId: input.runId });
    const design = await rt.store.loadDesign(input.projectId);
    const waiting = await activeRun(rt.store, input.projectId);
    const cut = waiting?.status === 'interrupted' ? null : shortcut(input, design);
    let reply: string;
    if (waiting?.status === 'interrupted') {
      // A generation run waits on the user: a message answers its question; anything else must wait for the cards.
      if (waiting.interrupt?.kind === 'question') {
        const { status } = await resumeRun(rt, waiting.runId, { kind: 'question', answer: input.message }, sink);
        reply = await replyForRun(rt, input.projectId, waiting.runId, status);
      } else if (waiting.interrupt?.kind === 'pick_concept') {
        // "Look 2", "three more", "the cover of 1 with the slides of 3" answer the card; other words wait for it.
        const choice = pickFromText(input.message);
        reply = choice ? await pickInChat(rt, waiting.runId, choice, input.projectId, sink) : PICK_REPLY;
      } else reply = BUSY_REPLY;
    } else if (cut?.kind === 'undo') {
      const restored = await withProjectLock(rt.store, input.projectId, () => rt.store.undo(input.projectId));
      if (restored) out.emit({ type: 'ops_applied', result: { version: restored.meta.head, applied: [], skipped: [], entryId: null }, author: 'agent' });
      reply = restored ? `Restored version ${restored.meta.head}.` : 'Nothing to undo.';
    } else if (cut?.kind === 'stale_selection') {
      reply = SELECT_FIRST;
    } else if (cut?.kind === 'generate') {
      const tool = agentTools().find((t) => t.name === 'generate');
      if (!tool) reply = NOT_YET;
      else {
        const state: LoopState = {
          rt, projectId: input.projectId, runId: input.runId, message: input.message, platform: input.platform, files: input.files, slides: input.slides, research: input.research, look: input.look,
          draft: new Draft(rt, input.projectId, design), sink: out, budget, screenshots: 0, skipped: [], polishing: false,
        };
        reply = (await tool.run(tool.schema.parse({}), state)).text;
      }
    } else {
      const { problems, summary } = await problemsFor(rt, input, design);
      const r = await runAgent(await projectRuntime(rt, input.projectId), {
        projectId: input.projectId, runId: input.runId, message: input.message, platform: input.platform, selection: input.selection,
        recentChat, lastCheckSummary: summary, problems, design, sink: out, budget,
      });
      // The edit is saved by now: a check that breaks must not read as a failed edit. The export checks again.
      const note = await checkWords(rt, input, design, budget, out).catch((e: unknown) => { console.error('[claim_check]', e); return null; });
      reply = [r.reply, note].filter(Boolean).join('\n\n');
    }
    answer.reply = reply;
    for (const text of chunks(reply)) out.emit({ type: 'message_delta', text });
    await appendChat(rt.store, input.projectId, { role: 'assistant', text: reply, runId: input.runId });
  } catch (err) {
    failed = true;
    answer.error = err instanceof Error ? err.message : String(err);
    const unavailable = err instanceof ModelUnavailableError;
    if (!unavailable) console.error('[chat]', err);
    out.emit({ type: 'error', error: { node: 'chat', message: err instanceof OutOfCreditsError ? 'The OpenAI account has no credits left; nothing was changed' : unavailable ? 'The model did not respond; try again' : 'Something went wrong; nothing was changed', retryable: unavailable } });
  }
  out.emit({ type: 'cost_update', totalUsd: budget.totalUsd });
  out.emit({ type: 'done' });
  out.mark({ type: 'run_status', status: failed ? 'failed' : 'done' });
  await out.flush();
  await writeRunMetrics(rt.store, {
    runId: input.runId, projectId: input.projectId, mode: 'interactive', status: failed ? 'failed' : 'done', startedAt, updatedAt: new Date().toISOString(),
  }, { input: { kind: 'notes', ...(input.platform ? { platform: input.platform } : {}) } })
    .catch((e: unknown) => console.error('[metrics]', e instanceof Error ? e.message : e));
  return answer;
}
