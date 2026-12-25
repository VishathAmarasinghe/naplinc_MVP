'use client';

import { create } from 'zustand';

/** How the editor is arranged on this screen. Nothing of it is saved with the carousel. */
export type Tab = 'design' | 'add' | 'part';
type Ui = {
  /** null: what the window has room for. */
  left: boolean | null;
  chat: boolean | null;
  /** A tab chosen by hand holds until something else is selected. */
  tab: { tab: Tab; for: string } | null;
  margins: boolean;
  /** The colour of the background is being chosen. */
  groundOpen: boolean;
  history: boolean;
  /** The gallery of templates is open, at this one or at all of them. */
  templates: { slug: string | null } | null;
  /** What a click in the Design tab changes: every slide, or the open one. */
  scope: 'all' | 'one';
  /** The linked part that is changed on this slide only. */
  here: string | null;
  /** The open parts of the Design tab. */
  sections: string[];
};
export const useUi = create<Ui>()(() => ({ left: null, chat: null, tab: null, margins: false, groundOpen: false, history: false, templates: null, scope: 'all', here: null, sections: ['template', 'colours'] }));
export const selectionKey = (chosen: string[]): string => chosen.join(' ');
