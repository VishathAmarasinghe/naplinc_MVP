import { create } from 'zustand';
import type { RunEvent } from '@vb/schema';
import { api, ApiError, type Engine, type ResumeValue } from '../api.ts';
import { useProject } from '../state/projectStore.ts';
import { finishWork } from './agentWork.ts';
import { newTurn, reduceRun, type AssistantTurn } from './runReducer.ts';
import { useGeneration } from './generationStore.ts';
import { postChat, postEvents } from './sse.ts';

export type ChatItem = { id: number; role: 'user'; text: string } | { id: number; role: 'assistant'; turn: AssistantTurn };

type ChatState = {
  projectId: string | null;
  items: ChatItem[];
  running: boolean;
  /** Entry ids of agent changes reverted from their card. */
  undone: Record<string, true>;
  /** The run the Debug panel shows: the last one sent or found in the chat log. */
  lastRunId: string | null;
  /** Bumped when a run ends, so views of the run reload. */
  runSeq: number;
  load(projectId: string): Promise<void>;
  /** `problems`: check ids the request is about ("Fix in chat" on a warning). `engine`: the system for a new design. */
  send(message: string, format?: 'single' | 'carousel', platform?: string, problems?: string[], engine?: Engine): Promise<void>;
  /** Answers the generation run's card; its events stream into a new assistant turn. */
  resume(value: ResumeValue): Promise<void>;
  /** Continues the two-agent run a server stop broke off, from its last saved step; its events stream into a new turn. */
  continueRun(): Promise<void>;
  undoChange(entryId: string): Promise<void>;
};

let nextId = 1;
const BUSY = 'Another request is still running on this project. Wait for it to finish, then send again.';

/**
 * After a reload: what the two agents of the project's open (or stopped) run have done so far, rebuilt from its recorded
 * events, as one finished turn. The run's first part was streamed by the chat message that started it, so its events are
 * in that chat run's record; the later parts are in the run's own. Null for no such run, or a classic one.
 */
async function restoredWork(projectId: string, chatRunIds: string[]): Promise<AssistantTurn | null> {
  const { run, stopped } = await api.activeRun(projectId);
  const r = run ?? stopped ?? null;
  if (r?.engine !== 'team') return null;
  const own = await api.runEvents(projectId, r.runId).catch(() => [] as RunEvent[]);
  let first: RunEvent[] = [];
  for (const id of [...new Set(chatRunIds)].reverse().slice(0, 3)) {
    const events = await api.runEvents(projectId, id).catch(() => [] as RunEvent[]);
    const at = events.findIndex((e) => e.type === 'run_status' && e.runId === r.runId);
    if (at >= 0) { first = events.slice(at); break; }
  }
  const all = [...first, ...own].filter((e) => e.type !== 'message_delta' && e.type !== 'error');
  if (!all.some((e) => e.type === 'agent_step')) return null;
  const turn = all.reduce(reduceRun, newTurn(r.runId));
  return { ...turn, running: false, text: 'The agents’ work on this design so far (restored after a reload).', steps: turn.steps.map((s) => ({ ...s, done: true })), work: finishWork(turn.work) };
}

/** What the user reads when a card's answer (or Continue) is refused. */
function resumeError(e: unknown): string {
  if (!(e instanceof ApiError)) return 'The run did not answer; try again';
  const code = (e.body as { error?: string } | null)?.error;
  switch (code) {
    case 'claim_number_not_in_quote': return 'An edited claim has a number that is not in its quote; change it back or remove the fact.';
    case 'concept_changed': return 'This design changed since you opened it, so nothing was saved. Preview it again, then use it.';
    case 'copy_changed': return 'The words changed since you opened the card. Read them again, then approve.';
    case 'text_too_long': return 'One of your texts is too long for the page; shorten it.';
    case 'empty_text': return 'A text cannot be empty; write something or leave it as it was.';
    case 'empty_comment': return 'Say what should change, then send it to the content agent.';
    case 'not_stopped': return 'This run is not stopped any more; nothing to continue.';
    default: return e.status === 409 ? BUSY : 'The run could not continue; try again';
  }
}

export const useChat = create<ChatState>((set, get) => {
  const updateTurn = (id: number, f: (t: AssistantTurn) => AssistantTurn) =>
    set({ items: get().items.map((it) => (it.id === id && it.role === 'assistant' ? { ...it, turn: f(it.turn) } : it)) });

  /** Streams a run's answer (a resume or a continue) into the assistant turn `turnId`. */
  const stream = async (projectId: string, turnId: number, path: string, body: unknown) => {
    try {
      await postEvents(path, body, (e) => {
        if (get().projectId !== projectId) return;
        updateTurn(turnId, (t) => reduceRun(t, e));
        useGeneration.getState().onEvent(e);
        if (e.type === 'ops_applied') void useProject.getState().reloadDesign();
      });
    } catch (e) {
      updateTurn(turnId, (t) => ({ ...t, error: resumeError(e) }));
      await useGeneration.getState().restore(projectId);
    } finally {
      updateTurn(turnId, (t) => ({ ...t, running: false, steps: t.steps.map((s) => ({ ...s, done: true })), work: finishWork(t.work) }));
      set({ running: false, runSeq: get().runSeq + 1 });
    }
  };

  return {
    projectId: null, items: [], running: false, undone: {}, lastRunId: null, runSeq: 0,

    async load(projectId) {
      set({ projectId, items: [], undone: {}, lastRunId: null });
      try {
        const log = await api.getChat(projectId);
        if (get().projectId !== projectId) return;
        set({
          items: log.map((m) => (m.role === 'user'
            ? { id: nextId++, role: 'user' as const, text: m.text }
            : { id: nextId++, role: 'assistant' as const, turn: { ...newTurn(m.runId), text: m.text, running: false } })),
          lastRunId: log.at(-1)?.runId ?? null,
        });
        const work = await restoredWork(projectId, log.map((m) => m.runId));
        if (work && get().projectId === projectId) set({ items: [...get().items, { id: nextId++, role: 'assistant', turn: work }] });
      } catch {
        // No chat log yet: start empty.
      }
    },

    async send(message, format, platform, problems, engine) {
      const project = useProject.getState();
      const projectId = project.meta?.id;
      if (!projectId || !project.design || get().running || !message.trim()) return;
      const turnId = nextId + 1;
      set({ running: true, items: [...get().items, { id: nextId++, role: 'user', text: message }, { id: nextId++, role: 'assistant', turn: newTurn() }] });
      try {
        await postChat(
          { projectId, message, selection: project.selection, format: format ?? project.design.format.kind, ...(platform ? { platform } : {}), ...(problems?.length ? { problems } : {}), ...(engine ? { engine } : {}) },
          (e) => {
            if (get().projectId !== projectId) return;
            updateTurn(turnId, (t) => reduceRun(t, e));
            useGeneration.getState().onEvent(e);
            if (e.type === 'run_status') set({ lastRunId: e.runId });
            if (e.type === 'ops_applied') void useProject.getState().reloadDesign();
          },
        );
      } catch (e) {
        const msg = e instanceof ApiError && e.status === 409 ? BUSY : 'The chat did not answer; try again';
        updateTurn(turnId, (t) => ({ ...t, error: msg }));
      } finally {
        updateTurn(turnId, (t) => ({ ...t, running: false, steps: t.steps.map((s) => ({ ...s, done: true })), work: finishWork(t.work) }));
        set({ running: false, runSeq: get().runSeq + 1 });
      }
    },

    async resume(value) {
      const projectId = get().projectId;
      const runId = useGeneration.getState().runId;
      if (!projectId || !runId || get().running) return;
      const turnId = nextId;
      set({ running: true, items: [...get().items, { id: nextId++, role: 'assistant', turn: newTurn(runId) }] });
      const answered = value.kind === 'pick_concept' && value.action === 'more' ? 'more' : value.kind === 'approve_copy' && value.action === 'change' ? 'change' : value.kind;
      useGeneration.getState().answered(answered);
      await stream(projectId, turnId, `/api/runs/${encodeURIComponent(runId)}/resume`, value);
    },

    async continueRun() {
      const projectId = get().projectId;
      const stopped = useGeneration.getState().stopped;
      if (!projectId || !stopped || get().running) return;
      const turnId = nextId;
      set({ running: true, items: [...get().items, { id: nextId++, role: 'assistant', turn: newTurn(stopped.runId) }] });
      useGeneration.getState().continued(stopped.runId);
      await stream(projectId, turnId, `/api/runs/${encodeURIComponent(stopped.runId)}/continue`, {});
    },

    async undoChange(entryId) {
      const projectId = get().projectId;
      if (!projectId) return;
      try {
        await api.revertEntry(projectId, entryId);
        set({ undone: { ...get().undone, [entryId]: true } });
        await useProject.getState().reloadDesign();
      } catch (e) {
        useProject.getState().showToast(e instanceof ApiError ? e.message : 'The change could not be undone');
      }
    },
  };
});
