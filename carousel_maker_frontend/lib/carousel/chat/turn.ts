import type { ChatToolName, RunEvent, TeamMessage } from '@vb/schema';

/**
 * One turn of the conversation, built from its events. A live turn and an old one go through the same function, so an old
 * conversation looks as it did when it happened. Adapted from the visual builder's chat (runReducer, agentWork).
 */

type Side = Extract<RunEvent, { type: 'agent_step' }>['agent'];
export type StepItem = {
  kind: 'step'; callId: string; agent: Side; thinking: string; tool: string | null; args: Record<string, string>;
  text?: string; label?: string; result?: { text: string; ok: boolean };
};
export type LaneItem = StepItem | { kind: 'message'; message: TeamMessage } | { kind: 'version'; /** The slide it shows. */ slideId?: string; branch: string; version: number; picture: string; blocked: number } | { kind: 'mark'; text: string; bad?: true };

/** An agent at one job: the content agent at the words, the designer at the plan, at one look, or at one slide. */
export type Lane = { key: string; title: string; items: LaneItem[]; done: boolean };
export type Change = { entryId: string | null; version: number; label: string; applied: string[]; skipped: string[]; /** Where what was adjusted afterwards begins. */ polishFrom: number | null };
export type CopyChanges = Extract<RunEvent, { type: 'copy_changes' }>;
export type Ask = Extract<RunEvent, { type: 'interrupt' }>;

/** What happened, in the order it happened. */
export type Flow =
  | StepItem
  | { kind: 'line'; node: string; text: string; done: boolean }
  | { kind: 'lane'; key: string }
  | { kind: 'change'; change: Change }
  | { kind: 'view'; slug: string; name: string }
  | { kind: 'other'; text: string }
  | { kind: 'words'; changes: CopyChanges }
  | { kind: 'ask'; ask: Ask };

export type Turn = { flow: Flow[]; lanes: Record<string, Lane>; text: string; error: string | null; running: boolean; /** Its record says how it ended. */ over: boolean; /** The making of a carousel it belongs to. */ runId: string | null; /** Events read so far: a page that comes back asks for the rest. */ seen: number };
export const newTurn = (): Turn => ({ flow: [], lanes: {}, text: '', error: null, running: true, over: false, runId: null, seen: 0 });

const TITLES: Record<string, string> = { words: 'Content agent · writing the words', directions: 'Designer · planning three looks' };
const lookNo = (branch: string) => (/^c\d+$/.test(branch) ? branch.slice(1) : null);

type Placed = { branch?: string; slideId?: string };
const keyOf = (e: Placed, agent: Side): string => (e.branch ? [e.branch, e.slideId].filter(Boolean).join('/') : agent === 'content' ? 'words' : 'directions');
const titleOf = (e: Placed, key: string): string => TITLES[key] ?? (e.slideId ? `Slide ${e.slideId}` : `Look ${lookNo(e.branch ?? '') ?? ''}`.trim());

function withLane(t: Turn, key: string, title: string, change: (l: Lane) => Lane): Turn {
  const lane = t.lanes[key];
  return { ...t, lanes: { ...t.lanes, [key]: change(lane ?? { key, title, items: [], done: false }) }, flow: lane ? t.flow : [...t.flow, { kind: 'lane', key }] };
}
const add = (item: LaneItem) => (l: Lane): Lane => ({ ...l, items: [...l.items, item] });

/** Changes the last entry that passes; null when there is none. */
function changeLast<T>(list: T[], test: (x: T) => boolean, change: (x: T) => T): T[] | null {
  for (let i = list.length - 1; i >= 0; i--) if (test(list[i]!)) return list.map((x, j) => (j === i ? change(x) : x));
  return null;
}
const isStep = (x: { kind: string }): x is StepItem => x.kind === 'step';

/** The step with this call, wherever it is. */
function onStep(t: Turn, test: (s: StepItem) => boolean, change: (s: StepItem) => StepItem, lanes = Object.keys(t.lanes)): Turn {
  for (const key of [...lanes].reverse()) {
    const items = changeLast(t.lanes[key]!.items, (x) => isStep(x) && test(x), (x) => change(x as StepItem));
    if (items) return { ...t, lanes: { ...t.lanes, [key]: { ...t.lanes[key]!, items } } };
  }
  const flow = changeLast(t.flow, (x) => isStep(x) && test(x), (x) => change(x as StepItem));
  return flow ? { ...t, flow } : t;
}

/** Jobs of an agent with a line of their own that opens into what it did. */
const JOBS = new Set(['draft', 'slide', 'polish']);
const LINES: Record<string, string> = { facts: 'Checking the facts', design_review: 'Reviewing the design', claim_check: 'Checking the words', generate: 'Starting a new carousel' };
const ended = (t: Turn): Turn => ({ ...t, running: false, lanes: Object.fromEntries(Object.entries(t.lanes).map(([k, l]) => [k, { ...l, done: true }])), flow: t.flow.map((f) => (f.kind === 'line' ? { ...f, done: true } : f)) });

function reduce(t: Turn, e: RunEvent): Turn {
  switch (e.type) {
    case 'agent_step': {
      const step: StepItem = { kind: 'step', callId: e.callId, agent: e.agent, thinking: e.thinking, tool: e.tool, args: e.args ?? {}, ...(e.text ? { text: e.text } : {}) };
      if (e.agent === 'chat') return { ...t, flow: [...t.flow, step] };
      const key = keyOf(e, e.agent);
      return withLane(t, key, titleOf(e, key), add(step));
    }
    case 'agent_tool_result':
      return onStep(t, (s) => s.callId === e.callId && !s.result, (s) => ({ ...s, result: { text: e.text, ok: e.ok } }));
    case 'step_started': {
      if (JOBS.has(e.node) && e.branch) {
        const key = keyOf(e, 'design');
        const no = lookNo(e.branch);
        const title = e.node === 'draft' && no ? `Look ${no} · ${(e.label ?? '').replace(/^Drafting /, '')}` : e.label ?? titleOf(e, key);
        // The review of all slides is another job than the look it follows.
        const own = e.node === 'polish' ? `${key}/review` : key;
        return withLane(t, own, title, (l) => ({ ...l, title, done: false }));
      }
      // The tool of a step that is shown already: its words for people.
      const label = (s: StepItem) => s.tool === e.node && !s.label;
      const lanes = e.branch ? [laneNow(t, e)].filter((k): k is string => !!k) : Object.keys(t.lanes).filter((k) => k in TITLES);
      const named = onStep(t, label, (s) => ({ ...s, ...(e.label ? { label: e.label } : {}) }), lanes);
      if (named !== t || e.branch) return named;
      if (e.node === 'directions') return withLane(t, 'directions', TITLES.directions!, (l) => ({ ...l, done: false }));
      const text = e.label ?? LINES[e.node];
      return text ? { ...t, flow: [...t.flow, { kind: 'line', node: e.node, text, done: false }] } : t;
    }
    case 'step_done': {
      const key = JOBS.has(e.node) && e.branch ? laneNow(t, e) : e.node === 'directions' ? 'directions' : null;
      if (key && t.lanes[key]) return withLane(t, key, '', (l) => ({ ...l, done: true }));
      const flow = changeLast(t.flow, (x) => x.kind === 'line' && x.node === e.node && !x.done, (x) => ({ ...x, done: true }) as Flow);
      return flow ? { ...t, flow } : t;
    }
    case 'agent_message': {
      const key = e.branch ? laneNow(t, e) ?? keyOf(e, e.message.from) : keyOf(e, e.message.from);
      const next = withLane(t, key, titleOf(e, key), add({ kind: 'message', message: e.message }));
      // With its message to the designer the content agent is done: the words go to the user.
      return key === 'words' ? withLane(next, key, '', (l) => ({ ...l, done: true })) : next;
    }
    case 'copy_saved': { const key = e.branch ? laneNow(t, e) ?? keyOf(e, 'content') : 'words'; return withLane(t, key, titleOf(e, key), add({ kind: 'mark', text: `Words saved (version ${e.version}): “${e.headline}”` })); }
    case 'draft_updated': { const key = laneNow(t, e) ?? keyOf(e, 'design'); return withLane(t, key, titleOf(e, key), add({ kind: 'version', branch: e.branch, ...(e.slideId ? { slideId: e.slideId } : {}), version: e.version, picture: e.thumbnail, blocked: e.blocked })); }
    case 'polish_done': { const key = `${e.branch}/review`; return t.lanes[key] ? withLane(t, key, '', (l) => ({ ...l, done: true })) : t; }
    case 'ops_applied': {
      if (e.author !== 'agent') return t;
      const r = e.result as { version: number; entryId: string | null };
      const change: Change = { entryId: r.entryId, version: r.version, label: e.label ?? 'Changes', applied: e.said?.applied ?? [], skipped: e.said?.skipped ?? [], polishFrom: e.polishFrom ?? null };
      return { ...t, flow: [...t.flow, { kind: 'change', change }] };
    }
    // Shown once, where the last of them came.
    case 'template_view': return { ...t, flow: [...t.flow.filter((f) => f.kind !== 'view'), { kind: 'view', slug: e.slug, name: e.name }] };
    case 'new_carousel': return { ...t, flow: [...t.flow, { kind: 'other', text: e.text }] };
    case 'copy_changes': return e.changes.length || e.newFacts.length || e.labels.length ? { ...t, flow: [...t.flow, { kind: 'words', changes: e }] } : t;
    case 'interrupt': return { ...t, flow: [...t.flow, { kind: 'ask', ask: e }] };
    case 'agent_note': return { ...t, flow: [...t.flow, { kind: 'line', node: 'note', text: e.text, done: true }] };
    case 'message_delta': return { ...t, text: t.text + e.text };
    case 'error': {
      // One slide or one look that failed does not end the work.
      const key = e.error.branch && laneNow(t, { branch: e.error.branch });
      if (e.error.branch) return key ? withLane(t, key, '', add({ kind: 'mark', text: e.error.message, bad: true })) : { ...t, flow: [...t.flow, { kind: 'line', node: 'error', text: e.error.message, done: true }] };
      return { ...t, error: e.error.message };
    }
    case 'run_status': return e.status === 'running' ? { ...t, runId: e.runId } : e.runId === t.runId || !t.runId ? { ...t, runId: e.runId } : t;
    case 'done': return ended(t);
    default: return t;
  }
}

/** The open job of this look or slide: its review once that has begun. */
function laneNow(t: Turn, e: Placed): string | null {
  const key = [e.branch, e.slideId].filter(Boolean).join('/');
  const review = `${key}/review`;
  return t.lanes[review] ? review : t.lanes[key] ? key : null;
}

const endsIt = (e: RunEvent) => e.type === 'done' || (e.type === 'run_status' && e.status !== 'running');
export const reduceTurn = (t: Turn, e: RunEvent): Turn => ({ ...reduce(t, e), over: t.over || endsIt(e), seen: t.seen + 1 });
/** `running`: the job still works, and its next events are being read. */
export function turnOf(events: RunEvent[], running: boolean): Turn {
  const t = events.reduce(reduceTurn, newTurn());
  return running ? t : endTurn(t);
}
/** Nothing works at it any more. When nothing says how it ended, the server stopped in the middle of it. */
export const endTurn = (t: Turn): Turn => ({ ...ended(t), error: t.error ?? (t.over ? null : 'This was broken off when the server stopped.') });

// ---------- words for people ----------

const CHAT: Record<ChatToolName, string> = {
  read_design: 'Reading the slides', read_part: 'Reading a part', check_layout: 'Checking the layout', screenshot: 'Looking at the slide', apply_edit: 'Changing the slides',
  arrange: 'Arranging the parts', add_part: 'Adding a part', background: 'Changing the background', restyle: 'Changing the look', brand: 'Using your brand', use_template: 'Trying a template',
  make_readable: 'Making the words readable', make_picture: 'Making a picture', edit_slides: 'Changing the slides', draw_slide: 'Having a slide drawn', write_post_text: 'Writing the post text',
  undo_last_version: 'Going back a version', load_skill: 'Reading a guide', generate: 'Starting a new carousel', export: 'Exporting',
};
export const TOOLS: Record<string, string> = {
  ...CHAT,
  read_source: 'Reading the source', research: 'Searching the web', save_facts: 'Saving the facts', ask_user: 'Asking you a question', save_storyline: 'Saving the words',
  message_designer: 'Writing to the designer', plan_directions: 'Planning three looks', find_templates: 'Looking for templates', read_template: 'Reading a template', fill_template: 'Filling a template',
  draw_page: 'Drawing the slide', edit_page: 'Changing the slide', go_back: 'Going back to an earlier version', find_icon: 'Looking for icons', see_carousel: 'Looking at the carousel',
  message_content: 'Writing to the content agent', submit_design: 'Submitting the design',
};
const WHO: Record<Side, string> = { content: 'Content agent', design: 'Designer', chat: 'Agent' };
export const whoIs = (s: Side): string => WHO[s];
/** The agents call the slides p1, p2; a person counts them. */
export const stepLabel = (s: StepItem): string | null => s.label?.replace(/\bp(\d+)\b/g, 'slide $1') ?? (s.tool ? TOOLS[s.tool] ?? s.tool : null);

/** What an agent does right now. */
export function laneStatus(l: Lane): string {
  const last = [...l.items].reverse().find((x) => x.kind === 'step' || x.kind === 'message');
  if (last?.kind === 'step') return last.result ? `${WHO[last.agent]} is thinking…` : `${stepLabel(last) ?? 'Answering'}…`;
  if (last?.kind === 'message') return `${WHO[last.message.to]} is reading the message…`;
  return `${l.key === 'words' ? WHO.content : WHO.design} is thinking…`;
}
export function laneCounts(l: Lane): string {
  const n = (kind: LaneItem['kind'], one: string) => { const c = l.items.filter((x) => x.kind === kind).length; return c ? `${c} ${one}${c === 1 ? '' : 's'}` : null; };
  return [n('step', 'step'), n('message', 'message'), n('version', 'version')].filter(Boolean).join(' · ');
}
