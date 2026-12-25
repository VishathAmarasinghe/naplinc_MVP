'use client';

import { chainOf, findNode, findPage, linkedAround, spread } from '@vb/ops';
import { collectAssetIds, collectIconNames, type RenderCtx } from '@vb/renderer';
import { pageTokens, walkNodes, type Asset, type BrandKit, type Design, type Node, type Operation, type Page } from '@vb/schema';
import { create } from 'zustand';
import { api, ApiError, type ProjectBundle, type SheetLines } from './api';
import type { Box, Frame } from './geometry';
import { newId, Saver, type SaverView } from './saver';
import type { Gap, Guide } from './snap';
import type { StyleCopy } from './style';
import { useUi } from './ui';

type Loaded = { projectId: string; assets: Record<string, Asset>; brand: BrandKit; sheet: SheetLines | null; ctx: RenderCtx; steps: string[]; signed: ProjectBundle['signed']; icons: Record<string, string> };
export type Problem = { kind: 'missing' | 'failed'; text: string };

type State = {
  loaded: Loaded | null;
  view: SaverView | null;
  problem: Problem | null;
  pageId: string | null;
  /** Everything selected. */
  chosen: string[];
  /** The selected part when it is only one. */
  selection: string | null;
  /** The slide itself is selected: its background can be changed. */
  ground: boolean;
  /** The part whose words are being typed. */
  editing: string | null;
  /** The picture being moved inside its frame. */
  cropping: string | null;
  /** The look taken with “Copy style”, for the next part that is clicked. */
  painting: StyleCopy | null;
  /** null: the slide fills the room there is. */
  zoom: number | null;
  notices: { id: string; text: string }[];
};

export const useCarousel = create<State>()(() => ({
  loaded: null, view: null, problem: null, pageId: null, chosen: [], selection: null, ground: false, editing: null, cropping: null, painting: null, zoom: null, notices: [],
}));

type Live = {
  /** The selected part, where it is right now; the box around all of them when there are several. */
  frame: Frame | null;
  /** Each of several selected parts. */
  frames: Frame[];
  hover: Frame | null;
  guides: Guide[];
  /** Equal distances the moving part stands in. */
  gaps: Gap[];
  /** Drawn over empty space to select what it touches. */
  marquee: Box | null;
  busy: 'move' | 'size' | 'nudge' | 'turn' | 'crop' | null;
  /** Characters chosen while typing. */
  words: { start: number; end: number } | null;
  /** Goes up when a slide was drawn again, for everything that reads values from the drawing. */
  drawn: number;
};
/** What changes many times a second, apart from the rest so that only the overlay follows it. */
export const useLive = create<Live>()(() => ({ frame: null, frames: [], hover: null, guides: [], gaps: [], marquee: null, busy: null, words: null, drawn: 0 }));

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
  const { pageId, chosen, view: was } = get();
  const pages = view.design.pages;
  const left = chosen.filter((id) => findNode(view.design, id));
  set({
    view,
    ...(pages.some((p) => p.id === pageId) ? {} : { pageId: pages[0]!.id }),
    ...(left.length < chosen.length ? { chosen: left, selection: left.length === 1 ? left[0]! : null, editing: null, cropping: null } : {}),
  });
  if (view.design !== was?.design) void fetchMissing(view.design);
}

const sizesOf = (assets: Record<string, Asset>) => Object.fromEntries(Object.entries(assets).map(([k, a]) => [k, { width: a.width, height: a.height, brightness: a.brightness }]));
export function makeCtx(id: string, brand: BrandKit, assets: Record<string, Asset>, icons: Record<string, string>): RenderCtx {
  return {
    brand, icon: (name) => icons[name], filesBaseUrl: '/files', mode: 'canvas',
    assetUrl: (a) => `/files/projects/${encodeURIComponent(id)}/assets/${encodeURIComponent(assets[a]?.preview ?? a)}`,
    assets: sizesOf(assets),
  };
}
/** Icons and pictures that the slides may use from now on. */
export function learn(more: { icons?: Record<string, string>; assets?: Record<string, Asset> }): void {
  set((s) => {
    if (!s.loaded) return {};
    const icons = { ...s.loaded.icons, ...more.icons };
    const assets = { ...s.loaded.assets, ...more.assets };
    return { loaded: { ...s.loaded, icons, assets, ctx: makeCtx(s.loaded.projectId, s.loaded.brand, assets, icons) } };
  });
}
export async function learnIcons(names: string[]): Promise<void> {
  const known = get().loaded?.icons ?? {};
  const missing = names.filter((n) => known[n] === undefined);
  if (missing.length) learn({ icons: await api.iconSvgs(missing) });
}

/** What a design from somewhere else (the agent, an older version) uses and this tab has not seen. Asked for once. */
const asked = new Set<string>();
async function fetchMissing(design: Design): Promise<void> {
  const { loaded } = get();
  if (!loaded) return;
  const fresh = (list: string[], known: Record<string, unknown>) => list.filter((x) => known[x] === undefined && !asked.has(x));
  const icons = fresh(collectIconNames(design), loaded.icons);
  const assets = fresh(collectAssetIds(design), loaded.assets);
  if (!icons.length && !assets.length) return;
  [...icons, ...assets].forEach((x) => asked.add(x));
  const [svgs, bundle] = await Promise.all([icons.length ? api.iconSvgs(icons) : {}, assets.length ? api.getProject(loaded.projectId) : null]).catch(() => [{}, null] as const);
  if (get().loaded?.projectId === loaded.projectId) learn({ icons: svgs, ...(bundle ? { assets: bundle.assets } : {}) });
}

export async function openProject(id: string): Promise<void> {
  closeProject();
  const turn = ++opening;
  try {
    const [{ meta, design, assets, sheet, steps, signed }, brand] = await Promise.all([api.getProject(id), api.brand()]);
    const names = collectIconNames(design);
    const icons = names.length ? await api.iconSvgs(names) : {};
    if (turn !== opening) return;
    asked.clear();
    saver = new Saver({ meta, design }, {
      api, tab: tabId(), storage: browser(() => localStorage, null), onNotice: notify,
      onChange: (view) => { if (turn === opening) onView(view); },
    });
    const place = readPlace(id);
    const { view } = saver;
    const pageId = view.design.pages.some((p) => p.id === place.pageId) ? place.pageId! : view.design.pages[0]!.id;
    set({ loaded: { projectId: id, assets, brand, sheet, steps: steps ?? [], signed, icons, ctx: makeCtx(id, brand, assets, icons) }, view, problem: null, pageId, zoom: place.zoom ?? null, ...NOTHING });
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
  set({ loaded: null, view: null, problem: null, pageId: null, ...NOTHING, notices: [] });
  useLive.setState({ frame: null, frames: [], hover: null, guides: [], gaps: [], marquee: null, busy: null, words: null });
}

/** Changes made elsewhere (another tab, the agent) are picked up when the user comes back to this tab. */
export async function lookForChanges(): Promise<void> {
  const { loaded } = get();
  if (!loaded || !saver) return;
  saver.retryNow();
  if (saver.view.waiting) return;
  const now = await api.getProject(loaded.projectId).catch(() => null);
  if (now && get().loaded?.projectId === loaded.projectId) takeOver(now);
}

/** The version the agents just made, with the user's waiting edits on top of it. */
export async function takeNewest(): Promise<void> {
  const id = get().loaded?.projectId;
  for (let i = 0; id && i < 5; i++) {
    await saver?.flush(3000);
    const before = get().view?.meta.head;
    const now = await api.getProject(id).catch(() => null);
    if (get().loaded?.projectId !== id) return;
    // An edit that was saved while the answer was on its way is newer than the answer.
    if (now && get().view?.meta.head === before && !get().view?.waiting) { takeOver(now); return; }
  }
}

/** The carousel as the server has it now, with what belongs to that version. */
function takeOver(now: ProjectBundle): void {
  learn({ assets: now.assets });
  set((s) => (s.loaded ? { loaded: { ...s.loaded, sheet: now.sheet, steps: now.steps } } : {}));
  saver?.refresh({ meta: now.meta, design: now.design });
}

/** An older version becomes the newest one; the versions in between stay. */
export async function restoreVersion(n: number): Promise<boolean> {
  const id = get().loaded?.projectId;
  if (!id || !saver) return false;
  if (!(await saver.flush())) { notify('Your last changes are not saved yet. Try again when the connection is back.'); return false; }
  try {
    await api.restore(id, n);
    const now = await api.getProject(id);
    if (get().loaded?.projectId !== id) return false;
    select(null);
    takeOver(now);
    return true;
  } catch (e) {
    notify(`Version ${n} could not be restored: ${e instanceof Error ? e.message : String(e)}.`);
    return false;
  }
}
export const connectionIsBack = (): void => saver?.retryNow();

// ---------- editing ----------

/** `raw`: these operations say themselves what happens to the linked copies of a part; otherwise all copies follow. */
export function edit(ops: Operation[], opts: Parameters<Saver['edit']>[1] & { raw?: boolean } = {}): boolean {
  const { raw, ...rest } = opts;
  const d = design();
  const { here } = useUi.getState();
  return !!d && (saver?.edit(raw ? ops : spread(d, ops, (id) => id === here), rest) ?? false);
}
/** True once every edit is saved. */
export const allSaved = async (): Promise<boolean> => (await saver?.flush()) ?? false;
export const closeEdit = (key?: string): void => saver?.close(key);
export const discardEdit = (key: string): void => saver?.discard(key);
export const undo = (): void => saver?.undo();
export const redo = (): void => saver?.redo();

export function renameLocal(name: string): void {
  set((s) => (s.view ? { view: { ...s.view, meta: { ...s.view.meta, name } } } : {}));
}

export const design = (): Design | null => get().view?.design ?? null;
export const nodeOf = (id: string | null): Node | null => { const d = design(); return (id && d && findNode(d, id)?.node) || null; };

export const pageNow = (): Page | null => { const [d, id] = [design(), get().pageId]; return (d && id && findPage(d, id)?.page) || null; };
/** The part and everything around it on its slide, from the inside out. */
export const chainNow = (id: string): Node[] => { const page = homeOf(id); return page ? chainOf(page.root, id) : []; };
/** The slide a part stands on. Another one than the open slide when only its other half is seen here. */
export const homeOf = (id: string): Page | null => { const d = design(); return (d && findNode(d, id)?.page) || null; };
/** The colours the open slide is drawn with, or the slide of a part. */
export const tokensNow = (id?: string): Design['tokens'] => { const d = design(); return d ? pageTokens(d, (id ? homeOf(id) : null) ?? pageNow() ?? undefined) : {}; };
/** The linked part a part is or is in. */
export const linkOf = (id: string): Node | null => { const d = design(); return (d && linkedAround(d, id)?.root) || null; };
/** Locked by the user, by itself or with the group it is in. */
export const isPinned = (id: string | null): boolean => !!id && chainNow(id).some((n) => n.pinned);

export const NOTHING = { chosen: [] as string[], selection: null, ground: false, editing: null, cropping: null, painting: null };

/** A part inside another selected one goes with it, so it is not selected on its own. */
const outermost = (ids: string[]) => { const all = new Set(ids); return [...all].filter((id) => !chainNow(id).slice(1).some((n) => all.has(n.id))); };

export function choose(ids: string[]): void {
  const { chosen, cropping, ground } = get();
  const next = outermost(ids);
  if (!ground && next.length === chosen.length && next.every((id, i) => chosen[i] === id)) return;
  const selection = next.length === 1 ? next[0]! : null;
  // "Only here" was said about the part that was selected.
  if (useUi.getState().here && !next.some((id) => linkOf(id)?.id === useUi.getState().here)) useUi.setState({ here: null });
  set({ chosen: next, selection, ground: false, ...(cropping && cropping !== selection ? { cropping: null } : {}) });
}
export const select = (id: string | null): void => choose(id ? [id] : []);
export function selectGround(): void { choose([]); set({ ground: true }); }

/** The part with everything grouped with it. */
export function withGroup(id: string): string[] {
  const group = nodeOf(id)?.group;
  const page = pageNow();
  if (!group || !page) return [id];
  return [...walkNodes(page.root)].filter((n) => n.group === group).map((n) => n.id);
}

/** Shift and a click: in or out of the selection. */
export function toggle(id: string): void {
  const { chosen } = get();
  const all = withGroup(id);
  // Its parent (or a part inside it) makes way: both together would move it twice.
  const rest = chosen.filter((x) => !chainNow(id).some((n) => n.id === x) || x === id);
  choose(chosen.includes(id) ? chosen.filter((x) => !all.includes(x)) : [...rest.filter((x) => !chainNow(x).some((n) => all.includes(n.id))), ...all]);
}

export function goTo(pageId: string): void {
  if (get().pageId === pageId) return;
  set({ pageId, ...NOTHING, painting: get().painting });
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
