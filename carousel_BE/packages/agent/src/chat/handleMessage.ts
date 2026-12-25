import { COST_CAP_USD, type CheckItem, type Design, type RunEvent, type Storyline } from '@vb/schema';
import { withProjectLock } from '@vb/store';
import { runAgent, type AgentInput } from '../agent/runAgent.ts';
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
import { OutOfCreditsError, openSwitch, RunStoppedError } from '../graph/stop.ts';
import { toPng } from '@vb/assets';
import { findNode } from '@vb/ops';
import { BUSY_REPLY, replyForRun } from '../tools/generate.ts';
import { runLogSink, writeRunMetrics } from '../metrics/metrics.ts';
import { addEntry, changeEvent, changesIn, openChat, readChat, type About } from './conversations.ts';
import { pickFromText, saysYes } from './pickText.ts';
import { wordsDraft } from '../graph/wordsDraft.ts';
import { selectedParts, shortcut, type ChatInput } from './shortcuts.ts';

export type { ChatInput } from './shortcuts.ts';

const SELECT_FIRST = 'Select a part on the canvas first, then ask again.';
const NOT_YET = "That isn't available yet in this prototype.";

const SUMMARY_LINES = 10;
/** What the agent remembers of the conversation. Its older thinking is kept for people, not sent again: it would make every message dearer. */
const RECENT_MESSAGES = 6;
const EARLIER_CHANGES = 12;

/** The uploaded pictures of the message, small enough for the agent to look at. */
async function sentPictures(rt: Runtime, input: ChatInput): Promise<NonNullable<AgentInput['pictures']>> {
  if (!input.pictures?.length) return [];
  const assets = await rt.store.listAssets(input.projectId);
  return (await Promise.all(input.pictures.map(async (id, i) => {
    const a = assets[id];
    const file = a && await rt.store.readProjectFile(input.projectId, `assets/${a.preview}`);
    return file ? [{ id, name: a.alt ?? `Picture ${i + 1}`, width: a.width, height: a.height, image: { png: await toPng(file, PICTURE_WIDTH), detail: 'low' as const, caption: id } }] : [];
  }))).flat();
}
const PICTURE_WIDTH = 768;

/** What the message was about, by names that stay readable when the parts are gone. */
function aboutOf(input: ChatInput, design: Design, pictures: { id: string; name: string }[]): About | null {
  const no = design.pages.findIndex((p) => p.id === input.pageId) + 1;
  const parts = selectedParts(input).flatMap((id) => { const n = findNode(design, id)?.node; return n ? [{ id, name: n.name ?? n.role ?? 'Part' }] : []; });
  const about: About = {
    ...(no ? { slide: { id: input.pageId!, no } } : {}), ...(parts.length ? { parts } : {}),
    ...(pictures.length ? { pictures: pictures.map(({ id, name }) => ({ id, name })) } : {}), ...(input.files?.length ? { files: input.files } : {}),
  };
  return Object.keys(about).length ? about : null;
}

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
  const seen: RunEvent[] = [];
  const out = runLogSink(rt.store, input.projectId, input.runId, { emit: (e) => { seen.push(e); sink.emit(e); } });
  const stop = openSwitch(input.runId);
  const startedAt = new Date().toISOString();
  out.mark({ type: 'run_status', status: 'running' });
  let failed = false;
  const answer: { reply?: string; error?: string } = {};
  let chatId: string | undefined;
  const budget = new RunBudget(COST_CAP_USD);
  try {
    const design = await rt.store.loadDesign(input.projectId);
    const pictures = await sentPictures(rt, input);
    chatId = await openChat(rt.store, input.projectId, input.chatId, input.message);
    // Only this conversation: a new one is a fresh start.
    const talk = (await readChat(rt.store, input.projectId, chatId)).filter((m) => m.role !== 'note');
    const recentChat = talk.slice(-RECENT_MESSAGES).map((m) => ({ role: m.role, text: m.text }));
    const about = aboutOf(input, design, pictures);
    await addEntry(rt.store, input.projectId, chatId, { role: 'user', text: input.message, runId: input.runId, ...(about ? { about } : {}) });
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
      } else if (waiting.interrupt?.kind === 'approve_copy') {
        // What is written while the words wait is about the words. Their own changes go along with it.
        const { version } = (waiting.interrupt.data as { storyline: Storyline }).storyline;
        const edits = (await wordsDraft(rt.store, input.projectId, waiting.runId, version))?.edits ?? [];
        const { status } = await resumeRun(rt, waiting.runId, saysYes(input.message) ? { kind: 'approve_copy', action: 'approve', version, edits } : { kind: 'approve_copy', action: 'change', version, edits, comment: input.message.slice(0, 2000) }, sink);
        reply = await replyForRun(rt, input.projectId, waiting.runId, status);
      } else reply = BUSY_REPLY;
    } else if (cut?.kind === 'undo') {
      const restored = await withProjectLock(rt.store, input.projectId, () => rt.store.undo(input.projectId));
      if (restored) out.emit(changeEvent({ version: restored.meta.head, applied: [], skipped: [], entryId: null }, `Back to version ${restored.meta.head}`));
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
        projectId: input.projectId, runId: input.runId, message: input.message, platform: input.platform, selection: input.selection, parts: selectedParts(input).filter((id) => findNode(design, id)), pageId: input.pageId, pictures,
        earlier: talk.flatMap((m) => m.changes ?? []).slice(-EARLIER_CHANGES), recentChat, lastCheckSummary: summary, problems, design, sink: out, budget,
      });
      // The edit is saved by now: a check that breaks must not read as a failed edit. The export checks again.
      const note = await checkWords(rt, input, design, budget, out).catch((e: unknown) => { console.error('[claim_check]', e); return null; });
      reply = [r.reply, note].filter(Boolean).join('\n\n');
    }
    answer.reply = reply;
    for (const text of chunks(reply)) out.emit({ type: 'message_delta', text });
    const changes = changesIn(seen);
    await addEntry(rt.store, input.projectId, chatId, { role: 'assistant', text: reply, runId: input.runId, ...(changes.length ? { changes } : {}) });
  } catch (err) {
    if (err instanceof RunStoppedError && !(err instanceof OutOfCreditsError)) {
      const changes = changesIn(seen);
      const reply = changes.length ? 'Stopped. What was saved before stays; you can undo it.' : 'Stopped. Nothing was changed.';
      answer.reply = reply;
      out.emit({ type: 'message_delta', text: reply });
      await addEntry(rt.store, input.projectId, chatId!, { role: 'assistant', text: reply, runId: input.runId, ...(changes.length ? { changes } : {}) });
    } else {
    failed = true;
    answer.error = err instanceof Error ? err.message : String(err);
    const unavailable = err instanceof ModelUnavailableError;
    if (!unavailable) console.error('[chat]', err);
    out.emit({ type: 'error', error: { node: 'chat', message: err instanceof OutOfCreditsError ? 'The OpenAI account has no credits left; nothing was changed' : unavailable ? 'The model did not respond; try again' : 'Something went wrong; nothing was changed', retryable: unavailable } });
    }
  } finally {
    stop.close();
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
