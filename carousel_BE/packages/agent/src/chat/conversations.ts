import { describeOp, describeSkipped } from '@vb/ops';
import { RunEventSchema, type Design, type OpResult, type RunEvent } from '@vb/schema';
import { KeyedMutex, NotFoundError, PathError, type Storage } from '@vb/store';

/**
 * The conversations of a carousel (docs/carousel-frontend-plan.md 5.9). A conversation is an ordered list of entries; what
 * the agents did for an entry of the user is in the events of its turn, the same events that were streamed when it was
 * live. So an old conversation is drawn from the same data as a running one.
 */

/** What a message was about. The names are kept, so the line still reads well when the part is gone. */
export type About = { slide?: { id: string; no: number }; parts?: { id: string; name: string }[]; pictures?: { id: string; name: string }[]; files?: string[] };
/** `runId` is the turn: its events are in runs/<runId>/events.jsonl. `button`: the user answered a card. `note`: something that happened to the carousel. */
export type ChatEntry = { role: 'user' | 'assistant' | 'note'; text: string; at: string; runId: string; about?: About; button?: true; /** Versions this turn made, for the agent's memory. */ changes?: string[] };
export type ChatInfo = { id: string; name: string; createdAt: string; usedAt: string; changes: number; deletedAt?: string };
export type ChatTurn = ChatEntry & { events: RunEvent[] };

export const CHAT_ID = /^[a-z0-9-]{1,40}$/;
const OLD_FILE = 'chat.jsonl';
const FIRST = 'first';
const INDEX = 'chats/index.json';
const UNDONE = 'chats/undone.jsonl';
const NAME_MAX = 60;
export const CHAT_BIN_DAYS = 30;

const busy = new KeyedMutex();
const fileOf = (id: string) => { if (!CHAT_ID.test(id)) throw new PathError(`invalid conversation id "${id}"`); return `chats/${id}.jsonl`; };
export const eventsFile = (turn: string) => `runs/${turn}/events.jsonl`;

async function lines<T>(store: Storage, projectId: string, file: string): Promise<T[]> {
  const buf = await store.readProjectFile(projectId, file);
  // A line that was being written when the server stopped is left out.
  return (buf?.toString('utf8') ?? '').split('\n').flatMap((l) => { try { return l.trim() ? [JSON.parse(l) as T] : []; } catch { return []; } });
}

/** The first words of a message, as the name of its conversation. */
export function nameFrom(text: string): string {
  const line = text.trim().replace(/\s+/g, ' ');
  return line.length <= NAME_MAX ? line || 'Conversation' : `${line.slice(0, NAME_MAX).replace(/\s+\S*$/, '')}…`;
}

async function readIndex(store: Storage, projectId: string): Promise<ChatInfo[]> {
  const buf = await store.readProjectFile(projectId, INDEX);
  if (buf) return JSON.parse(buf.toString('utf8')) as ChatInfo[];
  // Before there were conversations a carousel had one chat: it is the first of them. The old file stays as it was.
  const old = await lines<ChatEntry>(store, projectId, OLD_FILE);
  if (!old.length) return [];
  const first: ChatInfo = { id: FIRST, name: nameFrom(old.find((e) => e.role === 'user')?.text ?? ''), createdAt: old[0]!.at, usedAt: old.at(-1)!.at, changes: 0 };
  await store.writeProjectFile(projectId, fileOf(FIRST), old.map((e) => `${JSON.stringify(e)}\n`).join(''));
  await writeIndex(store, projectId, [first]);
  return [first];
}
const writeIndex = (store: Storage, projectId: string, list: ChatInfo[]) => store.writeProjectFile(projectId, INDEX, JSON.stringify(list, null, 2));

/** Reads the list, changes it and writes it, one change at a time. `change` gives null when nothing is to be written. */
function withIndex<T>(store: Storage, projectId: string, change: (list: ChatInfo[]) => Promise<{ list: ChatInfo[] | null; out: T }> | { list: ChatInfo[] | null; out: T }): Promise<T> {
  return busy.run(`${store.root}/${projectId}`, async () => {
    const { list, out } = await change(await readIndex(store, projectId));
    if (list) await writeIndex(store, projectId, list);
    return out;
  });
}

const lastFirst = (a: ChatInfo, b: ChatInfo) => b.usedAt.localeCompare(a.usedAt);

/** The last used first. Those in the bin for too long go for good, with what was recorded for them. */
export function listChats(store: Storage, projectId: string, now = Date.now()): Promise<ChatInfo[]> {
  return withIndex(store, projectId, async (list) => {
    const old = list.filter((c) => c.deletedAt && now - Date.parse(c.deletedAt) > CHAT_BIN_DAYS * 86_400_000);
    for (const c of old) {
      const turns = new Set((await lines<ChatEntry>(store, projectId, fileOf(c.id))).map((e) => e.runId).filter(Boolean));
      for (const t of turns) await store.removeProjectFile(projectId, eventsFile(t));
      await store.removeProjectFile(projectId, fileOf(c.id));
    }
    const left = list.filter((c) => !old.includes(c));
    return { list: old.length ? left : null, out: [...left].sort(lastFirst) };
  });
}

/** Conversations with these words in their name or in what was written. */
export async function searchChats(store: Storage, projectId: string, words: string): Promise<ChatInfo[]> {
  const q = words.trim().toLowerCase();
  const all = await listChats(store, projectId);
  if (!q) return all;
  const found = await Promise.all(all.map(async (c) => c.name.toLowerCase().includes(q) || (await lines<ChatEntry>(store, projectId, fileOf(c.id))).some((e) => e.text.toLowerCase().includes(q))));
  return all.filter((_, i) => found[i]);
}

/** The conversation a message goes to: the one named, made now when it is new; else the last used one. */
export function openChat(store: Storage, projectId: string, id: string | undefined, text: string): Promise<string> {
  return withIndex(store, projectId, (list) => {
    const known = id ? list.find((c) => c.id === id) : [...list].filter((c) => !c.deletedAt).sort(lastFirst)[0];
    const at = new Date().toISOString();
    if (known) return { list: list.map((c) => { if (c !== known) return c; const { deletedAt: _, ...rest } = c; return { ...rest, usedAt: at }; }), out: known.id };
    const fresh: ChatInfo = { id: id ?? FIRST, name: nameFrom(text), createdAt: at, usedAt: at, changes: 0 };
    fileOf(fresh.id);
    return { list: [...list, fresh], out: fresh.id };
  });
}

export function changeChat(store: Storage, projectId: string, id: string, change: { name?: string; inBin?: boolean; changes?: number }): Promise<ChatInfo> {
  return withIndex(store, projectId, (list) => {
    const known = list.find((c) => c.id === id);
    if (!known) throw new NotFoundError(`conversation ${id} not found`);
    const { deletedAt, ...rest } = known;
    const inBin = change.inBin ?? !!deletedAt;
    const next: ChatInfo = { ...rest, ...(change.name ? { name: change.name } : {}), changes: rest.changes + (change.changes ?? 0), ...(inBin ? { deletedAt: deletedAt ?? new Date().toISOString() } : {}) };
    return { list: list.map((c) => (c === known ? next : c)), out: next };
  });
}

export const addEntry = (store: Storage, projectId: string, chatId: string, e: Omit<ChatEntry, 'at'>) => store.appendProjectLine(projectId, fileOf(chatId), { ...e, at: new Date().toISOString() });

/** The entries of a conversation; without an id those of the last used one. */
export async function readChat(store: Storage, projectId: string, chatId?: string): Promise<ChatEntry[]> {
  const id = chatId ?? (await listChats(store, projectId)).find((c) => !c.deletedAt)?.id;
  return id ? lines<ChatEntry>(store, projectId, fileOf(id)) : [];
}

/** A line about something that happened to the carousel, in the conversation used last. */
export async function noteInChat(store: Storage, projectId: string, text: string): Promise<void> {
  const last = (await listChats(store, projectId)).find((c) => !c.deletedAt);
  if (last) await addEntry(store, projectId, last.id, { role: 'note', text, runId: '' });
}

/** Changes the user took back from their card, so the card still says so later. */
export const noteUndone = (store: Storage, projectId: string, entryId: string) => store.appendProjectLine(projectId, UNDONE, { entryId });

export async function readEvents(store: Storage, projectId: string, turn: string): Promise<RunEvent[]> {
  return (await lines<unknown>(store, projectId, eventsFile(turn))).flatMap((e) => { const p = RunEventSchema.safeParse(e); return p.success ? [p.data] : []; });
}

/** The newest turns before the place `before` (default: the end), each with its events. */
export async function chatPage(store: Storage, projectId: string, chatId: string, at: { before?: number; limit: number }): Promise<{ turns: ChatTurn[]; from: number; undone: string[] }> {
  const entries = await lines<ChatEntry>(store, projectId, fileOf(chatId));
  const asked = entries.map((e, i) => ({ e, i })).filter(({ e }) => e.role !== 'assistant');
  const end = at.before ?? entries.length;
  const shown = asked.filter(({ i }) => i < end).slice(-at.limit);
  const turns = await Promise.all(shown.map(async ({ e }): Promise<ChatTurn> => {
    const events = e.runId ? await readEvents(store, projectId, e.runId) : [];
    if (events.length || !e.runId) return { ...e, events };
    // Older than the recorded events: the answer alone.
    const answer = entries.find((x) => x.role === 'assistant' && x.runId === e.runId);
    return { ...e, events: answer ? [{ type: 'message_delta', text: answer.text }, { type: 'done' }] : [] };
  }));
  return { turns, from: shown[0]?.i ?? 0, undone: (await lines<{ entryId: string }>(store, projectId, UNDONE)).map((x) => x.entryId) };
}

type Applied = Extract<RunEvent, { type: 'ops_applied' }>;
/** A change as the chat shows it: what it is called and what it did, in words that stay true when the parts are gone. */
export const changeEvent = (result: OpResult, label: string, before?: Design, polishFrom?: number): Applied => ({
  type: 'ops_applied', result, author: 'agent', label, ...(polishFrom !== undefined ? { polishFrom } : {}),
  ...(before && (result.applied.length || result.skipped.length) ? { said: { applied: result.applied.map((op) => describeOp(op, before)), skipped: result.skipped.map((s) => describeSkipped(s, before)) } } : {}),
});
/** The versions a turn made, by name. A change where everything was skipped made none. */
export const changesIn = (events: RunEvent[]): string[] => events.flatMap((e) => {
  if (e.type !== 'ops_applied' || e.author !== 'agent') return [];
  return e.result.applied.length || !e.result.skipped.length ? [`version ${e.result.version}: ${e.label ?? 'a change'}`] : [];
});

/** The line in the conversation for an answer given on a card. */
export function answerLine(v: { kind: string; action?: string; answer?: string | null; edits?: unknown[]; comment?: string; conceptId?: string; coverOf?: string }): string {
  const no = (id?: string) => id?.replace(/^c/, '') ?? '';
  const own = v.edits?.length ? `, with ${v.edits.length} ${v.edits.length === 1 ? 'text' : 'texts'} of your own` : '';
  if (v.kind === 'question') return v.answer ?? 'You skipped the question';
  if (v.kind === 'approve_copy') return v.action === 'change' ? v.comment ?? '' : `You approved the words${own}`;
  if (v.action === 'more') return 'You asked for three more looks';
  return v.action === 'mix' ? `You picked the cover of look ${no(v.coverOf)} with the slides of look ${no(v.conceptId)}` : `You picked look ${no(v.conceptId)}`;
}
