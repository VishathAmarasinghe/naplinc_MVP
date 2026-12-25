'use client';

import { create } from 'zustand';

/** How the editor is arranged on this screen. Nothing of it is saved with the carousel. */
export type Panel = 'templates' | 'colours' | 'fonts' | 'background' | 'brand' | 'elements' | 'pictures' | 'layers';
type Ui = {
  /** The panel beside the icons. It only changes when the user says so, never because something is selected. */
  panel: Panel;
  /** Whether it is open; null: what the window has room for. */
  left: boolean | null;
  /** Place and size of what is selected, shown over the panel until it is closed or nothing is selected. */
  position: boolean;
  chat: boolean | null;
  margins: boolean;
  /** The colour of the background is being chosen. */
  groundOpen: boolean;
  history: boolean;
  export: boolean;
  /** The list of what is wrong with the slides. */
  toCheck: boolean;
  /** The gallery of templates is open, at this one or at all of them. */
  templates: { slug: string | null; /** Its slides with the user's words, at once. */ review?: true } | null;
  /** What a click on a look changes: every slide, or the open one. */
  scope: 'all' | 'one';
  /** The linked part that is changed on this slide only. */
  here: string | null;
};
export const useUi = create<Ui>()(() => ({ panel: 'templates', left: null, position: false, chat: null, margins: false, groundOpen: false, history: false, export: false, toCheck: false, templates: null, scope: 'all', here: null }));
export const openPanel = (panel: Panel): void => useUi.setState({ panel, left: true, position: false });
