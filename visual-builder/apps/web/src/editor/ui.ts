import { create } from 'zustand';
import { useEditor } from './store.ts';

/** How the editor is arranged on this screen. Only the width of the chat is remembered. */
export type Panel = 'templates' | 'text' | 'elements' | 'charts' | 'tables' | 'pictures' | 'colours' | 'fonts' | 'background' | 'layers';
export const CHAT = { min: 300, start: 340, max: 560 };
export const chatWidth = (w: number): number => Math.round(Math.min(CHAT.max, Math.max(CHAT.min, w)));

type Ui = {
  /** The panel the user opened with the icons. The settings of a part lie over it as long as the part is selected. */
  panel: Panel;
  /** Whether the left side is open; null: what the window has room for. */
  left: boolean | null;
  /** Shown over the panel for the selected part: its settings, or its place and size. Null: the panel itself. */
  part: 'edit' | 'position' | null;
  chat: boolean;
  chatWidth: number;
  margins: boolean;
  /** The colour of the background is being chosen. */
  groundOpen: boolean;
  history: boolean;
};

const KEY = 'vb.chat-width';
const kept = (): number => { try { return chatWidth(Number(localStorage.getItem(KEY)) || CHAT.start); } catch { return CHAT.start; } };

export const useUi = create<Ui>()(() => ({ panel: 'templates', left: null, part: null, chat: true, chatWidth: kept(), margins: false, groundOpen: false, history: false }));

export const openPanel = (panel: Panel): void => useUi.setState({ panel, left: true, part: null });
/** The settings of the selected part; opens the left side when it is closed. */
export const openPart = (part: 'edit' | 'position'): void => useUi.setState({ part, left: true });
/**
 * After a click on the canvas: the settings of what is selected lie over the open panel. Layers stays, because it shows
 * the selection itself; a closed left side stays closed.
 */
export function showPart(): void {
  const { part, panel } = useUi.getState();
  if (!part && panel !== 'layers' && useEditor.getState().chosen.length) useUi.setState({ part: 'edit' });
}
// Nothing selected: the panel that was open before comes back.
useEditor.subscribe((now, was) => { if (now.chosen !== was.chosen && !now.chosen.length && useUi.getState().part) useUi.setState({ part: null }); });

export function setChatWidth(w: number): void {
  const next = chatWidth(w);
  useUi.setState({ chatWidth: next });
  try { localStorage.setItem(KEY, String(next)); } catch { /* it is only a wish of this screen */ }
}
