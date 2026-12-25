'use client';

import { nameOf, nodeOf } from '@vb/hands';
import { create } from 'zustand';
import { uploadPicture } from '../add';
import { api, ApiError, type About, type Answer, type ChatInfo, type ChatTurn, type LiveJob, type RunInfo } from '../api';
import { settleGestures } from '../gestures';
import { askReading } from '../reading';
import { newId } from '../saver';
import { allSaved, choose, goTo, notify, renameLocal, takeNewest, undo, useCarousel } from '../store';
import { stopTyping } from '../typing';
import { useUi } from '../ui';
import { readEvents, type Numbered } from './sse';
import { flushWords } from '../words';
import { NEW_NAME, startOptions } from '../start';
import { stageNow } from '../stage';
import { endTurn, newTurn, reduceTurn, turnOf, type Change, type Turn } from './turn';

/**
 * The conversations of the open carousel (docs/carousel-frontend-plan.md 5.9). The job the agents work on is followed on its
 * own, whichever conversation is shown, so that switching or reloading never loses anything of it.
 */

export type Entry = { key: string; role: 'user' | 'note'; text: string; about?: About; button?: true; /** null: a note, which has no answer. */ turn: Turn | null };
type Live = { chatId: string; turnId: string | null; entry: Entry };
type Picture = { id: string; name: string };

type State = {
  projectId: string | null;
  chats: ChatInfo[];
  /** The conversation that is shown. A new one is not in the list until its first message. */
  chatId: string;
  entries: Entry[];
  /** Where the oldest shown entry stands; 0 when there is nothing before it. */
  from: number;
  undone: string[];
  live: Live | null;
  run: RunInfo | null;
  stopped: RunInfo | null;
  loading: boolean;
  problem: string | null;
  list: boolean;
  draft: string;
  pictures: Picture[];
  uploading: number;
  /** The selection the next message is not about. */
  notAbout: string;
  /** Goes up when the field for the message should take the keyboard. */
  focus: number;
};
const draftKey = (id: string) => `carousel.draft.${id}`;
/** What was typed and not sent, also after the tab was closed. */
export const keptDraft = (id: string): string => { try { return localStorage.getItem(draftKey(id)) ?? ''; } catch { return ''; } };
export const keepDraft = (id: string, text: string): void => { try { if (text) localStorage.setItem(draftKey(id), text); else localStorage.removeItem(draftKey(id)); } catch { /* no storage */ } };

const EMPTY = { chats: [], chatId: '', entries: [], from: 0, undone: [], live: null, run: null, stopped: null, loading: true, problem: null, list: false, draft: '', pictures: [], uploading: 0, notAbout: '' };
export const useChat = create<State>()(() => ({ projectId: null, ...EMPTY, focus: 0 }));
const get = useChat.getState;
const set = useChat.setState;

export const PICTURES_MAX = 6;
const RETRY_MS = [300, 1000, 2000, 4000, 8000];
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const said = (e: unknown) => (e instanceof Error ? e.message : String(e));

let following: AbortController | null = null;
/** Changes with the carousel: answers for the one before are left. */
let opened = 0;

const placeKey = (id: string) => `carousel.chat.${id}`;
const keepPlace = () => { const { projectId, chatId } = get(); try { if (projectId) localStorage.setItem(placeKey(projectId), chatId); } catch { /* no storage: the last used one opens */ } };
const lastPlace = (id: string) => { try { return localStorage.getItem(placeKey(id)); } catch { return null; } };

const entryOf = (t: ChatTurn): Entry => ({ key: t.runId || `${t.at}-${t.text}`, role: t.role, text: t.text, ...(t.about ? { about: t.about } : {}), ...(t.button ? { button: true as const } : {}), turn: t.role === 'note' ? null : turnOf(t.events, false) });

// ---------- opening ----------

useCarousel.subscribe((now, was) => {
  if (now.loaded?.projectId === was.loaded?.projectId) return;
  opened++;
  following?.abort();
  following = null;
  const id = now.loaded?.projectId ?? null;
  set({ projectId: id, ...EMPTY, ...(id ? { draft: keptDraft(id) } : {}) });
  if (now.loaded) void load();
});

useChat.subscribe((now, was) => { if (now.projectId && now.projectId === was.projectId && now.draft !== was.draft) keepDraft(now.projectId, now.draft); });

let loaded: Promise<void> = Promise.resolve();
export const load = (): Promise<void> => (loaded = readAll());
async function readAll(): Promise<void> {
  const { projectId } = get();
  const mine = opened;
  if (!projectId) return;
  set({ loading: true, problem: null });
  try {
    const [{ chats, live }, run] = await Promise.all([api.chats(projectId), api.run(projectId)]);
    if (mine !== opened) return;
    set({ chats, ...run });
    const there = chats.filter((c) => !c.deletedAt);
    const last = lastPlace(projectId);
    // Where the agents work, then where the user was, then the last used one.
    const id = live?.chatId ?? there.find((c) => c.id === last)?.id ?? there[0]?.id;
    if (live) await join(live);
    if (mine === opened) { if (id) await openChat(id); else newChat(false); }
  } catch (e) { if (mine === opened) set({ loading: false, problem: said(e) }); }
}

/** `ready`: the user asked for it, so the field takes the keyboard. On opening a carousel the slide keeps it. */
export function newChat(ready = true): void {
  set((s) => ({ chatId: newId(), entries: [], from: 0, loading: false, problem: null, list: false, ...(ready ? { focus: s.focus + 1 } : {}) }));
  keepPlace();
}

export async function openChat(chatId: string): Promise<void> {
  const { projectId } = get();
  if (!projectId) return;
  set({ chatId, entries: [], from: 0, loading: true, problem: null, list: false });
  keepPlace();
  try {
    const page = await api.chatPage(projectId, chatId);
    if (get().chatId !== chatId || get().projectId !== projectId) return;
    set({ entries: page.turns.filter((t) => t.runId !== get().live?.turnId || !t.runId).map(entryOf), from: page.from, undone: page.undone, loading: false });
  } catch (e) { if (get().chatId === chatId) set({ loading: false, problem: said(e) }); }
}

/** The part of a long conversation before what is shown. */
export async function loadOlder(): Promise<void> {
  const { projectId, chatId, from, loading } = get();
  if (!projectId || !from || loading) return;
  set({ loading: true });
  try {
    const page = await api.chatPage(projectId, chatId, from);
    if (get().chatId === chatId && get().projectId === projectId) set((s) => ({ entries: [...page.turns.map(entryOf), ...s.entries], from: page.from, loading: false }));
  } catch (e) { if (get().chatId === chatId) set({ loading: false }); notify(`Older messages could not be loaded: ${said(e)}`); }
}

export async function refreshList(words = ''): Promise<ChatInfo[]> {
  const { projectId } = get();
  if (!projectId) return [];
  const { chats } = await api.chats(projectId, words);
  if (!words && get().projectId === projectId) set({ chats });
  return chats;
}

/** In the bin, or back out of it. */
export async function putInBin(id: string, inBin: boolean): Promise<void> {
  const { projectId } = get();
  if (!projectId) return;
  try {
    await (inBin ? api.binChat(projectId, id) : api.unbinChat(projectId, id));
    await refreshList();
    if (inBin && get().chatId === id) { newChat(false); set({ list: true }); }
  } catch (e) { notify(said(e)); }
}
export async function renameChat(id: string, name: string): Promise<void> {
  const { projectId, chats } = get();
  const next = name.trim();
  if (!projectId || !next || chats.find((c) => c.id === id)?.name === next) return;
  try { await api.renameChat(projectId, id, next); await refreshList(); } catch (e) { notify(`The name could not be saved: ${said(e)}`); }
}

// ---------- the job of the agents ----------

const patchLive = (change: (l: Live) => Live) => set((s) => (s.live ? { live: change(s.live) } : {}));

function take({ n, event }: Numbered): void {
  const { live } = get();
  // A page that came back may be sent what it has already.
  if (!live?.entry.turn || (n !== null && n < live.entry.turn.seen)) return;
  patchLive((l) => ({ ...l, entry: { ...l.entry, turn: reduceTurn(l.entry.turn!, event) } }));
  if (event.type === 'ops_applied' && event.author === 'agent') void takeNewest();
  // The record of the making says now what it works on.
  if (event.type === 'run_status' && event.status === 'running') void refreshRun();
}

async function refreshRun(): Promise<void> {
  const { projectId } = get();
  const run = projectId ? await api.run(projectId).catch(() => null) : null;
  if (run && get().projectId === projectId) set(run);
}

/** Follows a job that is known by its number until it ends, also through a lost connection. */
async function follow(projectId: string, turnId: string, stop: AbortController): Promise<void> {
  for (let tries = 0; !stop.signal.aborted; tries++) {
    const seen = get().live?.entry.turn?.seen ?? 0;
    try { await readEvents(`/api/projects/${encodeURIComponent(projectId)}/turns/${turnId}/events?from=${seen}`, undefined, take, stop.signal); return; } catch (e) {
      if (stop.signal.aborted || !(e instanceof ApiError) || (e.status > 0 && e.status < 500)) throw e;
      if ((get().live?.entry.turn?.seen ?? 0) > seen) tries = 0;
      await wait(RETRY_MS[Math.min(tries, RETRY_MS.length - 1)]!);
    }
  }
}

/** The job is over: its turn goes to the others, and what it changed is on the slides. */
async function finish(stop: AbortController): Promise<void> {
  if (following !== stop) return;
  following = null;
  const { live, projectId } = get();
  if (!live || !projectId) return;
  const turn = live.entry.turn && endTurn(live.entry.turn);
  set((s) => ({ live: null, ...(s.chatId === live.chatId ? { entries: [...s.entries, { ...live.entry, turn }] } : {}) }));
  await Promise.all([takeNewest().then(() => { if (get().projectId === projectId) { if (turn?.flow.some((f) => f.kind === 'change')) askReading(); showView(turn); } }), refreshList().catch(() => {}), api.run(projectId).then((run) => { if (get().projectId === projectId) set(run); }).catch(() => {})]);
}

/** The slides of a template were asked for: the view where the user decides opens with the answer, over what is on the slides now. */
function showView(turn: Turn | null): void {
  const view = turn?.flow.findLast((f) => f.kind === 'view');
  if (view && turn!.text && !turn!.error && !useUi.getState().templates) openView(view.slug);
}
export const openView = (slug: string): void => useUi.setState({ templates: { slug, review: true } });

/** Goes on watching a job that was started before this page was opened, or in another tab. */
async function join(job: LiveJob): Promise<void> {
  const { projectId, live } = get();
  if (!projectId || (following && live?.turnId === job.turnId)) return;
  following?.abort();
  const stop = new AbortController();
  following = stop;
  const { turns } = await api.chatPage(projectId, job.chatId);
  if (following !== stop) return;
  const mine = turns.find((t) => t.runId === job.turnId);
  set((s) => ({
    live: { chatId: job.chatId, turnId: job.turnId, entry: { ...(mine ? entryOf(mine) : { key: job.turnId, role: 'user' as const, text: '' }), turn: mine ? turnOf(mine.events, true) : newTurn() } },
    entries: s.entries.filter((e) => e.key !== job.turnId),
  }));
  void follow(projectId, job.turnId, stop).catch((e) => { if (!stop.signal.aborted) console.warn('[chat]', said(e)); }).finally(() => { if (!stop.signal.aborted) void finish(stop); });
}

/** Another tab may have started something, or the connection was away. */
export async function lookAgain(): Promise<void> {
  const { projectId, live, loading } = get();
  if (!projectId || live || loading) return;
  const now = await Promise.all([api.chats(projectId), api.run(projectId)]).catch(() => null);
  if (!now || get().projectId !== projectId || get().live) return;
  const [{ chats, live: job }, run] = now;
  const { chatId, chats: was } = get();
  set({ chats, ...run });
  if (job) await join(job);
  if (chats.find((c) => c.id === chatId)?.usedAt !== was.find((c) => c.id === chatId)?.usedAt) await openChat(chatId);
}

/** Starts a job and watches it. False when it was refused; nothing was started then. */
async function start(path: string, body: unknown, entry: Omit<Entry, 'key' | 'turn'>): Promise<boolean> {
  const { projectId, chatId } = get();
  if (!projectId || get().live) return false;
  const stop = new AbortController();
  following = stop;
  set({ live: { chatId, turnId: null, entry: { ...entry, key: newId(), turn: newTurn() } }, problem: null });
  const refuse = (text: string) => { if (following === stop) { following = null; set({ live: null, problem: text }); } return false; };
  // The agents work on what is saved.
  if (!(await allSaved())) return refuse('Your last changes are not saved yet. Send it again when the connection is back.');
  if (stop.signal.aborted) return false;
  try {
    await readEvents(path, body, take, stop.signal, (turnId) => patchLive((l) => ({ ...l, turnId })));
  } catch (e) {
    if (stop.signal.aborted) return true;
    const turnId = get().live?.turnId;
    if (turnId) {
      // It was started; only the connection is gone.
      try { await follow(projectId, turnId, stop); } catch { /* its record has the rest */ }
    } else if (e instanceof ApiError && e.status === 409 && (e.body as { error?: string } | null)?.error === 'busy') {
      const { runId, chatId: at } = e.body as { runId: string; chatId: string };
      refuse('The agents are still at another job. Send this when they are done, or stop them.');
      await join({ turnId: runId, chatId: at, runId: null }).catch(() => {});
      return false;
    } else return refuse(e instanceof ApiError && e.status === 0 ? 'No connection to the server. Your message was not sent.' : `Your message was not taken: ${said(e)}`);
  }
  if (!stop.signal.aborted) await finish(stop);
  return true;
}

const chosenKey = (ids: string[]) => ids.join();
/** What the next message is about. */
export const aboutNow = (): string[] => { const { chosen } = useCarousel.getState(); return get().notAbout === chosenKey(chosen) ? [] : chosen; };
export const leaveOut = (): void => set({ notAbout: chosenKey(useCarousel.getState().chosen) });

export async function send(again?: Entry): Promise<void> {
  // Sent in the first moment: which conversation is open is not known yet.
  if (!get().chatId) { await loaded; if (!get().chatId) return; }
  const { draft, pictures, projectId, chatId, live, uploading } = get();
  const text = (again?.text ?? draft).trim();
  if (!projectId || !text || live || uploading) return;
  settleGestures();
  stopTyping();
  const stage = stageNow();
  // The agents get the message together with what was changed in the words.
  if (stage === 'words') await flushWords();
  if (stage === 'start') nameFrom(projectId, text);
  const { pageId, view } = useCarousel.getState();
  const pages = view?.design.pages ?? [];
  const slide = again?.about?.slide?.id ?? pageId ?? undefined;
  const parts = again ? (again.about?.parts ?? []).map((p) => p.id) : stage === 'edit' ? aboutNow() : [];
  const sent = again?.about?.pictures ?? pictures;
  // Until there is a carousel, no message is about one of its slides.
  const no = stage === 'edit' ? pages.findIndex((p) => p.id === slide) + 1 : 0;
  const about: About = again?.about ?? { ...(no ? { slide: { id: slide!, no } } : {}), ...(parts.length ? { parts: parts.map((id) => ({ id, name: nameOf(id) })) } : {}), ...(sent.length ? { pictures: sent } : {}) };
  if (!again) set({ draft: '', pictures: [] });
  const ok = await start('/api/chat', {
    projectId, chat: chatId, message: text, selection: parts.length === 1 ? { nodeId: parts[0] } : null,
    ...(no ? { page: slide } : {}), ...(parts.length > 1 ? { parts } : {}), ...(sent.length ? { pictures: sent.map((p) => p.id) } : {}),
    ...(stage === 'start' ? startOptions(projectId) : {}),
  }, { role: 'user', text, about });
  // What was not taken is not lost.
  if (!ok && !again && get().projectId === projectId && !get().draft) set({ draft: text, pictures: sent });
}

/** A new carousel is called by what it is about, until the user names it. */
function nameFrom(projectId: string, text: string): void {
  if (useCarousel.getState().view?.meta.name !== NEW_NAME) return;
  const line = text.split('\n')[0]!.replace(/\s+/g, ' ').trim();
  const name = line.length <= 60 ? line : `${line.slice(0, 60).replace(/\s+\S*$/, '')}…`;
  if (!name) return;
  renameLocal(name);
  void api.rename(projectId, name).catch(() => {});
}

export const answer = (runId: string, value: Answer, text: string): Promise<boolean> => start(`/api/runs/${encodeURIComponent(runId)}/resume?chat=${get().chatId}`, value, { role: 'user', text, button: true });
export const goOn = (runId: string): Promise<boolean> => start(`/api/runs/${encodeURIComponent(runId)}/continue?chat=${get().chatId}`, {}, { role: 'user', text: 'You continued the stopped work', button: true });

export async function stopWork(): Promise<void> {
  const { live } = get();
  const id = live?.turnId ?? live?.entry.turn?.runId;
  if (!id) return;
  try { await api.stop(id); } catch (e) { if (get().live) notify(`It could not be stopped: ${said(e)}`); }
}
/** Ends the making of a carousel that waits or was broken off. */
export async function giveUp(runId: string): Promise<void> {
  const { projectId } = get();
  try { await api.stop(runId); } catch (e) { notify(said(e)); }
  if (projectId) { const run = await api.run(projectId).catch(() => null); if (run && get().projectId === projectId) set(run); }
}

/** Takes back what one message changed; what was changed afterwards stays. */
export async function undoChange(c: Change): Promise<void> {
  const { projectId } = get();
  if (!projectId) return;
  if (!(await allSaved())) { notify('Your last changes are not saved yet. Try again when the connection is back.'); return; }
  if (!c.entryId) {
    // A drawn slide or an older version replaces the whole design: only the last step can go back.
    if (useCarousel.getState().view?.meta.head === c.version) { undo(); return; }
    notify(`Something was changed after this. Choose the version before ${c.version} in the list of versions.`);
    useUi.setState({ history: true });
    return;
  }
  try {
    const r = await api.revert(projectId, c.entryId);
    set((s) => ({ undone: [...s.undone, c.entryId!] }));
    await takeNewest();
    if (r.skipped?.length) notify(`Not everything could be taken back: ${r.skipped[0]!.message}.`);
  } catch (e) {
    const skipped = (e instanceof ApiError && (e.body as { skipped?: { message: string }[] } | null)?.skipped) || [];
    notify(`This change could not be taken back: ${skipped[0]?.message ?? said(e)}.`);
  }
}

// ---------- the next message ----------

export async function addPictures(files: File[]): Promise<void> {
  const room = PICTURES_MAX - get().pictures.length - get().uploading;
  if (files.length > room) notify(`A message can have ${PICTURES_MAX} pictures.`);
  const { projectId } = get();
  await Promise.all(files.slice(0, Math.max(0, room)).map(async (f) => {
    set((s) => ({ uploading: s.uploading + 1 }));
    const asset = await uploadPicture(f);
    if (get().projectId !== projectId) return;
    set((s) => ({ uploading: s.uploading - 1, ...(asset && !s.pictures.some((p) => p.id === asset.id) ? { pictures: [...s.pictures, { id: asset.id, name: f.name.slice(0, 80) }] } : {}) }));
  }));
}
export const removePicture = (id: string): void => set((s) => ({ pictures: s.pictures.filter((p) => p.id !== id) }));

/** Opens the chat for a message about what is selected. Nothing is sent: the user finishes the sentence. */
export function askInChat(text = ''): void {
  settleGestures();
  stopTyping();
  const narrow = !window.matchMedia('(min-width: 1280px)').matches;
  useUi.setState({ chat: true, ...(narrow ? { left: false, position: false } : {}) });
  set((s) => ({ list: false, notAbout: '', focus: s.focus + 1, ...(text ? { draft: s.draft.trim() ? `${s.draft.trimEnd()}\n${text}` : text } : {}) }));
}
export function redrawInChat(pageId: string): void {
  goTo(pageId);
  choose([]);
  const no = (useCarousel.getState().view?.design.pages.findIndex((p) => p.id === pageId) ?? 0) + 1;
  askInChat(`Draw slide ${no} again: `);
}
/** Selects what a message was about, as far as it still exists. */
export function showAbout(a: About): void {
  const pages = useCarousel.getState().view?.design.pages ?? [];
  if (a.slide && pages.some((p) => p.id === a.slide!.id)) goTo(a.slide.id);
  else if (a.slide) { notify('This slide is not in the carousel any more.'); return; }
  if (!a.parts?.length) return;
  const parts = a.parts.map((p) => p.id).filter((id) => nodeOf(id));
  if (parts.length) choose(parts); else notify('This part is not on the slide any more.');
}
