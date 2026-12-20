import { create } from 'zustand';
import { api, ApiError, type ResumeValue } from '../api.ts';
import { useProject } from '../state/projectStore.ts';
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
  /** `problems`: check ids the request is about ("Fix in chat" on a warning). */
  send(message: string, format?: 'single' | 'carousel', platform?: string, problems?: string[]): Promise<void>;
  /** Answers the generation run's card; its events stream into a new assistant turn. */
  resume(value: ResumeValue): Promise<void>;
  undoChange(entryId: string): Promise<void>;
};

let nextId = 1;
const BUSY = 'Another request is still running on this project. Wait for it to finish, then send again.';

export const useChat = create<ChatState>((set, get) => {
  const updateTurn = (id: number, f: (t: AssistantTurn) => AssistantTurn) =>
    set({ items: get().items.map((it) => (it.id === id && it.role === 'assistant' ? { ...it, turn: f(it.turn) } : it)) });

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
      } catch {
        // No chat log yet: start empty.
      }
    },

    async send(message, format, platform, problems) {
      const project = useProject.getState();
      const projectId = project.meta?.id;
      if (!projectId || !project.design || get().running || !message.trim()) return;
      const turnId = nextId + 1;
      set({ running: true, items: [...get().items, { id: nextId++, role: 'user', text: message }, { id: nextId++, role: 'assistant', turn: newTurn() }] });
      try {
        await postChat(
          { projectId, message, selection: project.selection, format: format ?? project.design.format.kind, ...(platform ? { platform } : {}), ...(problems?.length ? { problems } : {}) },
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
        updateTurn(turnId, (t) => ({ ...t, running: false, steps: t.steps.map((s) => ({ ...s, done: true })) }));
        set({ running: false, runSeq: get().runSeq + 1 });
      }
    },

    async resume(value) {
      const projectId = get().projectId;
      const runId = useGeneration.getState().runId;
      if (!projectId || !runId || get().running) return;
      const turnId = nextId;
      set({ running: true, items: [...get().items, { id: nextId++, role: 'assistant', turn: newTurn(runId) }] });
      useGeneration.getState().answered(value.kind === 'pick_concept' && value.action === 'more' ? 'more' : value.kind);
      try {
        await postEvents(`/api/runs/${encodeURIComponent(runId)}/resume`, value, (e) => {
          if (get().projectId !== projectId) return;
          updateTurn(turnId, (t) => reduceRun(t, e));
          useGeneration.getState().onEvent(e);
          if (e.type === 'ops_applied') void useProject.getState().reloadDesign();
        });
      } catch (e) {
        const code = e instanceof ApiError ? (e.body as { error?: string } | null)?.error : undefined;
        const msg = e instanceof ApiError
          ? code === 'claim_number_not_in_quote'
            ? 'An edited claim has a number that is not in its quote; change it back or remove the fact.'
            : code === 'concept_changed' ? 'This concept changed since you opened it, so nothing was saved. Preview it again, then use it.'
            : e.status === 409 ? BUSY : 'The run could not continue; try again'
          : 'The run did not answer; try again';
        updateTurn(turnId, (t) => ({ ...t, error: msg }));
        await useGeneration.getState().restore(projectId);
      } finally {
        updateTurn(turnId, (t) => ({ ...t, running: false, steps: t.steps.map((s) => ({ ...s, done: true })) }));
        set({ running: false, runSeq: get().runSeq + 1 });
      }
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
