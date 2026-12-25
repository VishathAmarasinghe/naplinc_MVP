import { findNode } from '@vb/ops';
import type { Design, LookChoices } from '@vb/schema';

export type ChatInput = {
  projectId: string; message: string; selection: { nodeId: string; itemId?: string } | null;
  /** The turn: its events and its metrics are kept under it. */
  runId: string;
  /** The conversation; the last used one when left out. */
  chatId?: string;
  /** Everything that is selected, when it is more than one part, and the slide that is open. */
  parts?: string[]; pageId?: string;
  /** Ids of uploaded pictures sent with the message. */
  pictures?: string[];
  /** Platform slug for a new design (workspace/platforms.json); default linkedin. */
  platform?: string;
  /** For a new carousel: ids of uploaded documents, how many slides, and whether the web may be searched. */
  files?: string[];
  slides?: number;
  research?: 'auto' | 'off';
  /** For a new carousel: what the user decided about its look. */
  look?: LookChoices;
  /** Check ids of the problems the user clicked "Fix in chat" on. */
  problems?: string[];
};
export type Shortcut = { kind: 'undo' } | { kind: 'stale_selection' } | { kind: 'generate' } | null;

const UNDO = /^\s*(undo|undo that|undo it)\s*[.!]?\s*$/i;

const isEmptyDesign = (d: Design) => d.pages.every((p) => {
  const root = p.root as { children?: unknown[]; runs?: unknown[] };
  return !root.children?.length && !root.runs?.length;
});

export const selectedParts = (input: Pick<ChatInput, 'selection' | 'parts'>): string[] => (input.parts?.length ? input.parts : input.selection ? [input.selection.nodeId] : []);

/** Messages answered by code, with no model call. */
export function shortcut(input: ChatInput, design: Design): Shortcut {
  if (UNDO.test(input.message)) return { kind: 'undo' };
  const parts = selectedParts(input);
  if (parts.length && !parts.some((id) => findNode(design, id))) return { kind: 'stale_selection' };
  // A few words are enough with a document: "Make a carousel".
  if (isEmptyDesign(design) && (input.files?.length || input.message.trim().split(/\s+/).length > 3)) return { kind: 'generate' };
  return null;
}
