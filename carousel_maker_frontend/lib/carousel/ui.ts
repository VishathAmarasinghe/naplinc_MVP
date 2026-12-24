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
};
export const useUi = create<Ui>()(() => ({ left: null, chat: null, tab: null, margins: false, groundOpen: false, history: false }));
export const selectionKey = (chosen: string[]): string => chosen.join(' ');
