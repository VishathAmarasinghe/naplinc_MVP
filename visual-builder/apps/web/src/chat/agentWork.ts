import type { RunEvent, TeamMessage } from '@vb/schema';

/**
 * What the two agents did during one answer (plan phase 5), built from the run's events: one lane for the content agent
 * writing the words, one for the designer planning the directions, and one per draft (or its polish). Each lane holds the
 * agents' steps (thinking, tool, result), the messages between them, and the page versions, in the order they came.
 */

export type StepItem = {
  kind: 'step'; callId: string; agent: 'content' | 'design'; thinking: string; tool: string | null; args: Record<string, string>;
  text?: string; label?: string; result?: { text: string; ok: boolean };
};
export type MessageItem = { kind: 'message'; message: TeamMessage };
export type VersionItem = { kind: 'version'; version: number; thumbnail: string; blocked: number };
export type MarkItem = { kind: 'mark'; text: string };
export type WorkItem = StepItem | MessageItem | VersionItem | MarkItem;

/** `key`: 'words', 'directions' or a concept id. `idea`: the draft's idea, from its step label. */
export type Lane = { key: string; idea: string | null; polish: boolean; items: WorkItem[]; done: boolean };
export type CopyChanges = Extract<RunEvent, { type: 'copy_changes' }>;
export type AgentWork = { lanes: Lane[]; changes: CopyChanges | null };

export const emptyWork = (): AgentWork => ({ lanes: [], changes: null });

/** The tools of the two agents: their steps show in the lanes, not in the step list. */
export const TEAM_TOOLS: Record<string, string> = {
  read_source: 'Reading the source', save_facts: 'Saving the facts', ask_user: 'Asking you a question', save_copy: 'Saving the words',
  message_designer: 'Writing to the designer', plan_directions: 'Planning three directions', draw_page: 'Drawing the page',
  edit_page: 'Changing the page', go_back: 'Going back to an earlier version', find_icon: 'Looking for icons', make_picture: 'Making a picture',
  message_content: 'Writing to the content agent', submit_design: 'Submitting the design', load_skill: 'Looking at a moodboard',
};

/** Tools today's chat agent has too: their steps go to the lanes only in a run of the two agents. */
const SHARED_TOOLS = new Set(['load_skill']);

/** Whether a step of this tool shows in the agents' lanes instead of the step list. */
export const inLanes = (tool: string, work: AgentWork): boolean => tool in TEAM_TOOLS && (!SHARED_TOOLS.has(tool) || work.lanes.length > 0);

/** The last entry that passes the test (Array.prototype.findLast is ES2023; the project targets ES2022). */
function lastWhere<T, S extends T = T>(list: T[], test: ((x: T) => x is S) | ((x: T) => boolean)): S | undefined {
  for (let i = list.length - 1; i >= 0; i--) if (test(list[i]!)) return list[i] as S;
  return undefined;
}

const laneKey = (branch: string | undefined, agent: 'content' | 'design') => branch ?? (agent === 'content' ? 'words' : 'directions');

function withLane(w: AgentWork, key: string, f: (l: Lane) => Lane): AgentWork {
  const i = w.lanes.findIndex((l) => l.key === key);
  if (i < 0) return { ...w, lanes: [...w.lanes, f({ key, idea: null, polish: false, items: [], done: false })] };
  return { ...w, lanes: w.lanes.map((l, j) => (j === i ? f(l) : l)) };
}
const add = (item: WorkItem) => (l: Lane): Lane => ({ ...l, items: [...l.items, item] });

function updateStep(l: Lane, find: (s: StepItem) => boolean, f: (s: StepItem) => StepItem): Lane {
  for (let i = l.items.length - 1; i >= 0; i--) {
    const it = l.items[i]!;
    if (it.kind === 'step' && find(it)) return { ...l, items: l.items.map((x, j) => (j === i ? f(it) : x)) };
  }
  return l;
}

export function reduceWork(w: AgentWork, e: RunEvent): AgentWork {
  switch (e.type) {
    case 'agent_step':
      return withLane(w, laneKey(e.branch, e.agent), add({
        kind: 'step', callId: e.callId, agent: e.agent, thinking: e.thinking, tool: e.tool, args: e.args ?? {}, ...(e.text ? { text: e.text } : {}),
      }));
    case 'agent_tool_result':
      return withLane(w, laneKey(e.branch, e.agent), (l) => updateStep(l, (s) => s.callId === e.callId, (s) => ({ ...s, result: { text: e.text, ok: e.ok } })));
    case 'step_started': {
      if (e.node === 'draft' || e.node === 'polish') {
        const idea = e.label?.replace(/^(Drafting|Polishing) /, '') ?? null;
        return withLane(w, e.branch ?? e.node, (l) => ({ ...l, idea: l.idea ?? idea, polish: e.node === 'polish', done: false }));
      }
      if (!(e.node in TEAM_TOOLS) || !e.label) return w;
      const key = e.branch ?? lastWhere(w.lanes, (l) => !l.done && (l.key === 'words' || l.key === 'directions'))?.key;
      if (!key || !w.lanes.some((l) => l.key === key)) return w;
      return withLane(w, key, (l) => updateStep(l, (s) => s.tool === e.node && !s.label, (s) => ({ ...s, label: e.label })));
    }
    case 'step_done':
      if ((e.node === 'draft' || e.node === 'polish' || e.node === 'directions') && w.lanes.some((l) => l.key === (e.branch ?? e.node))) {
        return withLane(w, e.branch ?? e.node, (l) => ({ ...l, done: true }));
      }
      return w;
    case 'agent_message': {
      const key = e.message.from === 'content' && !e.branch ? 'words' : laneKey(e.branch, e.message.from);
      const next = withLane(w, key, add({ kind: 'message', message: e.message }));
      // The content agent's hand-over ends its lane: the words go to the user now.
      return key === 'words' ? withLane(next, key, (l) => ({ ...l, done: true })) : next;
    }
    case 'copy_saved':
      return withLane(w, e.branch ?? 'words', add({ kind: 'mark', text: `Words saved (version ${e.version}): “${e.headline}”` }));
    case 'draft_updated':
      return withLane(w, e.branch, add({ kind: 'version', version: e.version, thumbnail: e.thumbnail, blocked: e.blocked }));
    case 'polish_started':
      return withLane(w, e.branch, (l) => ({ ...l, polish: true, done: false }));
    case 'polish_done':
      return withLane(w, e.branch, (l) => ({ ...add({ kind: 'mark', text: e.version ? `Polish finished at version ${e.version}` : 'Polish finished; the draft stays as it was' })(l), done: true }));
    case 'copy_changes':
      return { ...w, changes: e };
    case 'done':
      return { ...w, lanes: w.lanes.map((l) => ({ ...l, done: true })) };
    default:
      return w;
  }
}

/** Every lane finished: the turn has ended. */
export const finishWork = (w: AgentWork): AgentWork => ({ ...w, lanes: w.lanes.map((l) => ({ ...l, done: true })) });

/** The lane's title: who works on what. */
export function laneTitle(l: Lane): string {
  if (l.key === 'words') return 'Content agent · writing the words';
  if (l.key === 'directions') return 'Designer · planning three directions';
  const n = l.key.replace(/^c/, '');
  return `${l.polish ? 'Polishing draft' : 'Draft'} ${n}${l.idea ? ` · ${l.idea}` : ''}`;
}

/** What the lane is doing now, for the live line: the open step's label, or thinking. */
export function laneStatus(l: Lane): string {
  const open = lastWhere(l.items, (it): it is StepItem => it.kind === 'step' && !it.result);
  const who = (a: 'content' | 'design') => (a === 'content' ? 'Content agent' : 'Designer');
  if (open) return `${who(open.agent)}: ${open.label ?? (open.tool ? TEAM_TOOLS[open.tool] ?? open.tool : 'answering')}…`;
  const last = lastWhere(l.items, (it) => it.kind === 'step' || it.kind === 'message');
  if (last?.kind === 'message') return `${who(last.message.to)} is reading the message…`;
  if (last?.kind === 'step') return `${who(last.agent)} is thinking…`;
  return `${l.key === 'words' ? 'Content agent' : 'Designer'} is thinking…`;
}

/** Counts for the lane's header: steps, messages, versions. */
export function laneCounts(l: Lane): string {
  const n = (k: WorkItem['kind']) => l.items.filter((it) => it.kind === k).length;
  const part = (count: number, one: string) => (count ? `${count} ${one}${count === 1 ? '' : 's'}` : null);
  return [part(n('step'), 'step'), part(n('message'), 'message'), part(n('version'), 'version')].filter(Boolean).join(' · ');
}
