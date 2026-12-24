'use client';

import { findNode } from '@vb/ops';
import { collectIconNames, type RenderCtx } from '@vb/renderer';
import type { Asset, BrandKit, Design, Node, Operation } from '@vb/schema';
import { create } from 'zustand';
import { api, ApiError, type SheetLines } from './api';
import type { Box, Frame } from './geometry';
import { newId, Saver, type SaverView } from './saver';
import type { Guide } from './snap';

type Loaded = { projectId: string; assets: Record<string, Asset>; brand: BrandKit; sheet: SheetLines | null; ctx: RenderCtx };
export type Problem = { kind: 'missing' | 'failed'; text: string };

type State = {
  loaded: Loaded | null;
  view: SaverView | null;
  problem: Problem | null;
  pageId: string | null;
  selection: string | null;
  /** The part whose words are being typed. */
  editing: string | null;
  /** null: the slide fills the room there is. */
  zoom: number | null;
  notices: { id: string; text: string }[];
};

export const useCarousel = create<State>()(() => ({
  loaded: null, view: null, problem: null, pageId: null, selection: null, editing: null, zoom: null, notices: [],
}));

type Live = {
  /** The selected part, where it is right now. */
  frame: Frame | null;
  hover: Frame | null;
  guides: Guide[];
  busy: 'move' | 'size' | 'nudge' | null;
  /** Characters chosen while typing. */
  words: { start: number; end: number } | null;
  /** Goes up when a slide was drawn again, for everything that reads values from the drawing. */
  drawn: number;
};
/** What changes many times a second, apart from the rest so that only the overlay follows it. */
export const useLive = create<Live>()(() => ({ frame: null, hover: null, guides: [], busy: null, words: null, drawn: 0 }));

const get = useCarousel.getState;
const set = useCarousel.setState;

let saver: Saver | null = null;
let opening = 0;

const browser = <T>(fn: () => T, other: T): T => { try { return fn(); } catch { return other; } };

function tabId(): string {
  return browser(() => {
    const known = sessionStorage.getItem('carousel.tab');
    if (known) return known;
    const id = newId();
    sessionStorage.setItem('carousel.tab', id);
    return id;
  }, newId());
}

// ---------- where the user was ----------

type Place = { pageId?: string; zoom?: number | null };
const placeKey = (id: string) => `carousel.place.${id}`;
const readPlace = (id: string): Place => browser(() => JSON.parse(localStorage.getItem(placeKey(id)) ?? '{}') as Place, {});
function keepPlace(): void {
  const { loaded, pageId, zoom } = get();
  if (loaded && pageId) browser(() => localStorage.setItem(placeKey(loaded.projectId), JSON.stringify({ pageId, zoom })), undefined);
}

// ---------- opening ----------

export function notify(text: string): void {
  const id = newId();
  if (get().notices.some((n) => n.text === text)) return;
  set((s) => ({ notices: [...s.notices.slice(-2), { id, text }] }));
  setTimeout(() => dismiss(id), 9000);
}
export const dismiss = (id: string): void => set((s) => ({ notices: s.notices.filter((n) => n.id !== id) }));

function onView(view: SaverView): void {
  const { pageId, selection } = get();
  const pages = view.design.pages;
  set({
    view,
    ...(pages.some((p) => p.id === pageId) ? {} : { pageId: pages[0]!.id }),
    ...(selection && !findNode(view.design, selection) ? { selection: null, editing: null } : {}),
  });
}

export async function openProject(id: string): Promise<void> {
  closeProject();
  const turn = ++opening;
  try {
    const [{ meta, design, assets, sheet }, brand] = await Promise.all([api.getProject(id), api.brand()]);
    const names = collectIconNames(design);
    const icons = names.length ? await api.iconSvgs(names) : {};
    if (turn !== opening) return;
    const ctx: RenderCtx = {
      brand, icon: (name) => icons[name], filesBaseUrl: '/files', mode: 'canvas',
      assetUrl: (a) => `/files/projects/${encodeURIComponent(id)}/assets/${encodeURIComponent(assets[a]?.preview ?? a)}`,
      assets: Object.fromEntries(Object.entries(assets).map(([k, a]) => [k, { width: a.width, height: a.height, brightness: a.brightness }])),
    };
    saver = new Saver({ meta, design }, {
      api, tab: tabId(), storage: browser(() => localStorage, null), onNotice: notify,
      onChange: (view) => { if (turn === opening) onView(view); },
    });
    const place = readPlace(id);
    const { view } = saver;
    const pageId = view.design.pages.some((p) => p.id === place.pageId) ? place.pageId! : view.design.pages[0]!.id;
    set({ loaded: { projectId: id, assets, brand, sheet, ctx }, view, problem: null, pageId, zoom: place.zoom ?? null, selection: null, editing: null });
  } catch (e) {
    if (turn !== opening) return;
    const missing = e instanceof ApiError && (e.status === 404 || e.status === 400);
    set({ problem: missing ? { kind: 'missing', text: 'This carousel does not exist, or it was removed.' } : { kind: 'failed', text: e instanceof Error ? e.message : String(e) } });
  }
}

export function closeProject(): void {
  opening++;
  saver?.dispose();
  saver = null;
  set({ loaded: null, view: null, problem: null, pageId: null, selection: null, editing: null, notices: [] });
  useLive.setState({ frame: null, hover: null, guides: [], busy: null, words: null });
}

/** Changes made elsewhere (another tab, the agent) are picked up when the user comes back to this tab. */
export async function lookForChanges(): Promise<void> {
  const { loaded } = get();
  if (!loaded || !saver) return;
  saver.retryNow();
  if (saver.view.waiting) return;
  const now = await api.getProject(loaded.projectId).catch(() => null);
  if (now && get().loaded?.projectId === loaded.projectId) saver?.refresh({ meta: now.meta, design: now.design });
}
export const connectionIsBack = (): void => saver?.retryNow();

// ---------- editing ----------

export const edit = (ops: Operation[], opts?: Parameters<Saver['edit']>[1]): boolean => saver?.edit(ops, opts) ?? false;
export const closeEdit = (key?: string): void => saver?.close(key);
export const undo = (): void => saver?.undo();
export const redo = (): void => saver?.redo();

export function renameLocal(name: string): void {
  set((s) => (s.view ? { view: { ...s.view, meta: { ...s.view.meta, name } } } : {}));
}

export const design = (): Design | null => get().view?.design ?? null;
export const nodeOf = (id: string | null): Node | null => { const d = design(); return (id && d && findNode(d, id)?.node) || null; };

export function select(selection: string | null): void {
  if (get().selection !== selection) set({ selection });
}

export function goTo(pageId: string): void {
  if (get().pageId === pageId) return;
  set({ pageId, selection: null, editing: null });
  keepPlace();
}

export function goBy(step: 1 | -1): void {
  const { view, pageId } = get();
  const pages = view?.design.pages ?? [];
  const next = pages[pages.findIndex((p) => p.id === pageId) + step];
  if (next) goTo(next.id);
}

export const ZOOMS = [0.25, 0.33, 0.5, 0.67, 0.8, 1, 1.25, 1.5, 2];
export function setZoom(zoom: number | null): void {
  set({ zoom: zoom === null ? null : Math.min(2, Math.max(0.2, zoom)) });
  keepPlace();
}

export type { Box };
