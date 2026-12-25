'use client';

import type { GroundChoice, FontChoice, PaletteColors } from '@vb/schema';
import { create } from 'zustand';
import { api, type StartOptions } from './api';

/** What a new carousel starts with, besides the idea. It is kept in the browser until the carousel is there; the files lie with the carousel. */

export const NEW_NAME = 'New carousel';
type Picture = { id: string; name: string };
export type Start = {
  /** null: the content agent decides. */
  slides: number | null;
  search: boolean;
  files: Picture[];
  colors: (PaletteColors & { slug: string }) | null;
  fonts: { heading: FontChoice; body: FontChoice } | null;
  background: GroundChoice | null;
  template: { slug: string; name: string } | null;
  /** null: as in the brand. */
  sign: { name: string; handle: string } | null;
  logo: Picture | null;
  /** false: not in this one. null: as in the brand. */
  photo: Picture | false | null;
};
const NONE: Start = { slides: null, search: true, files: [], colors: null, fonts: null, background: null, template: null, sign: null, logo: null, photo: null };

const keyOf = (id: string) => `carousel.start.${id}`;
export const useStart = create<Start & { projectId: string | null }>()(() => ({ projectId: null, ...NONE }));

export function openStart(projectId: string): void {
  if (useStart.getState().projectId === projectId) return;
  let kept: Partial<Start> = {};
  try { kept = JSON.parse(localStorage.getItem(keyOf(projectId)) ?? '{}') as Partial<Start>; } catch { /* begins empty */ }
  useStart.setState({ ...NONE, ...kept, projectId });
}
export const setStart = (change: Partial<Start>): void => {
  useStart.setState(change);
  const { projectId, ...now } = useStart.getState();
  try { if (projectId) localStorage.setItem(keyOf(projectId), JSON.stringify(now)); } catch { /* no storage: it holds while the page is open */ }
};

/** The options as the message carries them; only what was really chosen. */
export function startOptions(projectId: string): StartOptions {
  openStart(projectId);
  const s = useStart.getState();
  const look = {
    ...(s.colors ? { colors: { bg: s.colors.bg, ink: s.colors.ink, accent: s.colors.accent, ...(s.colors.accent2 ? { accent2: s.colors.accent2 } : {}) } } : {}), ...(s.fonts ? { fonts: s.fonts } : {}), ...(s.background ? { background: s.background } : {}),
    ...(s.template ? { template: s.template.slug } : {}), ...(s.sign ? { name: s.sign.name.trim(), handle: s.sign.handle.trim() } : {}),
    ...(s.logo ? { logo: s.logo.id } : {}), ...(s.photo === null ? {} : { photo: s.photo ? s.photo.id : (false as const) }),
  };
  return { ...(s.slides ? { slides: s.slides } : {}), ...(s.search ? {} : { research: 'off' }), ...(s.files.length ? { files: s.files.map((f) => f.id) } : {}), ...(Object.keys(look).length ? { look } : {}) };
}

/** The place for a new carousel: the one that was opened and never used, or a new one. */
export async function newCarousel(): Promise<string> {
  const unused = (await api.listProjects()).find((p) => p.state === 'empty' && p.name === NEW_NAME);
  return (unused ?? (await api.create(NEW_NAME))).id;
}
