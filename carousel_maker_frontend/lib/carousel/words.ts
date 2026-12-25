'use client';

import { COPY_LIMITS, HEADLINE_MAX_CHARS, type CopyText } from '@vb/schema';
import { create } from 'zustand';
import { api, type WordsData, type WordsDraft } from './api';

/** The words before they are approved. What the user changes is saved while they type (docs/carousel-frontend-plan.md 5.8). */

export type Field = { id: string; label: string; text: string; max: number; facts: string[] };
export type WordsOfSlide = { id: string; title: string; fields: Field[] };
const CTA = 'callToAction';

/** The words of every slide, in the order they are read. */
export function fieldsOf({ storyline: s }: WordsData): WordsOfSlide[] {
  const field = (t: CopyText, label: string, max: number = COPY_LIMITS.textChars): Field => ({ id: t.id, label, text: t.text, max, facts: t.factIds });
  return s.slides.map((x, i) => ({
    id: x.id, title: `Slide ${i + 1}`,
    fields: [
      field(x.title, `Title of slide ${i + 1}`, HEADLINE_MAX_CHARS),
      ...(i ? [] : s.coverOptions.map((o, k) => field(o, `Other title ${k + 1} for the cover`, HEADLINE_MAX_CHARS))),
      ...x.texts.map((t, k) => field(t, `Text ${k + 1} of slide ${i + 1}`)),
      ...(i === s.slides.length - 1 && s.callToAction !== null ? [{ id: CTA, label: 'Call to action', text: s.callToAction, max: COPY_LIMITS.textChars, facts: [] }] : []),
    ],
  }));
}

type State = { runId: string | null; version: number; values: Record<string, string>; saved: 'saved' | 'saving' | 'failed' };
export const useWords = create<State>()(() => ({ runId: null, version: 0, values: {}, saved: 'saved' }));

const SAVE_MS = 500;
let timer: ReturnType<typeof setTimeout> | null = null;
let project = '';
let was: Record<string, string> = {};

export function openWords(projectId: string, runId: string, data: WordsData, draft: WordsDraft | undefined): void {
  const { version } = data.storyline;
  const now = useWords.getState();
  if (now.runId === runId && now.version === version) return;
  project = projectId;
  was = Object.fromEntries(fieldsOf(data).flatMap((s) => s.fields.map((f) => [f.id, f.text])));
  useWords.setState({ runId, version, values: draft?.version === version ? Object.fromEntries(draft.edits.map((e) => [e.id, e.text])) : {}, saved: 'saved' });
}

/** What differs from what the agent wrote. An empty text is no change to send: it is shown as a mistake. */
export const editsNow = (values = useWords.getState().values): { id: string; text: string }[] =>
  Object.entries(values).flatMap(([id, v]) => (v.trim() && v.trim() !== was[id] ? [{ id, text: v.trim() }] : []));

export function writeWord(id: string, text: string): void {
  useWords.setState((s) => ({ values: { ...s.values, [id]: text }, saved: 'saving' }));
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void flushWords(), SAVE_MS);
}

export async function flushWords(): Promise<void> {
  if (timer) clearTimeout(timer);
  timer = null;
  const { runId, version, values, saved } = useWords.getState();
  if (!runId || saved === 'saved') return;
  try {
    await api.saveWords(project, runId, { version, edits: editsNow(values) });
    if (useWords.getState().values === values) useWords.setState({ saved: 'saved' });
  } catch { if (useWords.getState().runId === runId) useWords.setState({ saved: 'failed' }); }
}
