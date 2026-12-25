'use client';

import { create } from 'zustand';
import { api, ApiError, type Exported, type ExportFormat, type ExportStop, type PostInfo } from './api';
import { askInChat } from './chat/chat';
import { settleGestures } from './gestures';
import { showProblem } from './reading';
import { allSaved, design, notify, takeNewest, useCarousel } from './store';
import { stopTyping } from './typing';
import { useUi } from './ui';

/** Export: the files, the text of the post, a description of each slide, and the check of the words before it. */

type State = {
  post: PostInfo | null;
  /** The text as it is being typed; null: as it is saved. */
  draft: string | null;
  busy: ExportFormat | 'post' | 'accept' | null;
  done: { format: ExportFormat; files: Exported['files']; version: number } | null;
  stop: ExportStop | null;
  error: string | null;
};
const EMPTY: State = { post: null, draft: null, busy: null, done: null, stop: null, error: null };
export const useExport = create<State>()(() => EMPTY);
const [get, set] = [useExport.getState, useExport.setState];
const projectId = () => useCarousel.getState().loaded?.projectId;
const said = (e: unknown) => (e instanceof Error ? e.message : String(e));

// What is typed is kept in the browser until the server has it.
const key = (id: string) => `carousel.post.${id}`;
const keep = (id: string, text: string | null) => { try { if (text === null) localStorage.removeItem(key(id)); else localStorage.setItem(key(id), text); } catch { /* no room: it is saved when the field is left */ } };
const kept = (id: string) => { try { return localStorage.getItem(key(id)); } catch { return null; } };

export async function openExport(): Promise<void> {
  const id = projectId();
  if (!id) return;
  settleGestures();
  stopTyping();
  set({ ...EMPTY, draft: kept(id) });
  useUi.setState({ export: true, toCheck: false });
  try {
    await allSaved();
    const post = await api.post(id);
    if (projectId() === id) set((s) => ({ post, draft: s.draft === post.text ? null : s.draft }));
  } catch (e) { set({ error: said(e) }); }
}

export function writePost(text: string): void {
  const id = projectId();
  if (id) keep(id, text);
  set({ draft: text });
}

/** True when the server has the text. It becomes a version of the carousel, so undo and older versions know it. */
export async function savePost(): Promise<boolean> {
  const [id, { draft, post }] = [projectId(), get()];
  if (!id || draft === null) return true;
  if (draft.trim() === post?.text) { keep(id, null); set({ draft: null }); return true; }
  if (post && draft.trim().length > post.max) return false;
  try {
    if (!(await allSaved())) throw new Error('there is no connection to the server');
    const now = await api.savePost(id, draft);
    if (projectId() !== id) return true;
    // It may have been typed on meanwhile.
    if (get().draft === draft) { keep(id, null); set({ draft: null }); }
    set({ post: now });
    await takeNewest();
    return true;
  } catch (e) {
    notify(`The text of the post is not saved yet: ${said(e)}. It is kept in this browser.`);
    return false;
  }
}

export async function closeExport(): Promise<void> {
  useUi.setState({ export: false });
  await savePost();
}

const NAMES: Record<ExportFormat, string> = { pdf: 'pdf', zip: 'zip', png: 'png' };
/** The name of the carousel as a file name on every system. */
export const fileName = (name: string, format: ExportFormat, no?: number): string => `${name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+|\.+$/g, '').slice(0, 80) || 'Carousel'}${no ? ` ${String(no).padStart(2, '0')}` : ''}.${NAMES[format]}`;
function download(url: string, name: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
}

export async function exportAs(format: ExportFormat): Promise<void> {
  const id = projectId();
  if (!id || get().busy) return;
  set({ busy: format, error: null, stop: null, done: null });
  try {
    if (!(await savePost())) throw new Error('The text of the post must be saved first.');
    if (!(await allSaved())) throw new Error('Your last changes are not saved yet. Try again when the connection is back.');
    const r = await api.export(id, format);
    if (projectId() !== id) return;
    set({ done: { format, files: r.files, version: r.version } });
    // Many pictures at once would each ask where to go; they are offered one by one.
    if (format !== 'png') download(r.files[0]!.url, fileName(useCarousel.getState().view?.meta.name ?? '', format));
  } catch (e) {
    if (projectId() !== id) return;
    const body = e instanceof ApiError && e.status === 409 ? e.body as ExportStop : null;
    if (body?.error === 'claims_open' || body?.error === 'foreign_name') set({ stop: body }); else set({ error: said(e) });
  } finally { if (projectId() === id) set({ busy: null }); }
}

export const openTexts = (stop: ExportStop | null) => (stop?.error === 'claims_open' ? stop.report.texts.filter((t) => (t.verdict === 'overstated' || t.verdict === 'unsupported') && !t.accepted) : []);

/** "It is right": the user answers for these words as they are now. */
export async function acceptTexts(partIds: string[]): Promise<void> {
  const id = projectId();
  if (!id) return;
  set({ busy: 'accept' });
  try {
    const report = await api.acceptClaims(id, partIds);
    set({ stop: { error: 'claims_open', report } });
  } catch (e) { set({ error: said(e) }); } finally { set({ busy: null }); }
}

export function showOnSlide(at: { pageId: string; partId: string }): void {
  void closeExport();
  // A line in the footer is made by code and is no part of its own.
  showProblem({ pageId: at.pageId, nodeId: at.partId.includes(':') ? '' : at.partId });
}
export function askAboutText(t: { pageId: string; partId: string; text: string; reason?: string; suggestion?: string }): void {
  showOnSlide(t);
  const no = (design()?.pages.findIndex((p) => p.id === t.pageId) ?? 0) + 1;
  askInChat(`Change “${t.text}” on slide ${no} so that the facts support it${t.reason ? ` (${t.reason})` : ''}. Leave the rest as it is.`);
}
export async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { notify('The text could not be copied. Select it and copy it by hand.'); return false; }
}
