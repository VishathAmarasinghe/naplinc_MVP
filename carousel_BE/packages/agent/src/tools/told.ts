import { describeSkipped, type ApplyOutcome } from '@vb/ops';
import type { Design } from '@vb/schema';
import { touchedPages } from '../edit/draft.ts';
import { untrusted } from '../prompts/untrusted.ts';
import type { HardToRead } from '../review/reading.ts';
import { openedLine } from './asked.ts';
import type { LoopState } from './types.ts';

/** What the agent hears after a change: what was kept, and what is not right on the slides now. */

/** "Only on slide 4": then a part that is the same on other slides stays as it is there. */
export const ONE_SLIDE_ONLY = /\b(only|just)\b[^.?!]*\b(slide|page|this|here)\b|\b(slide|page) \d+ only\b/i;

/** The words nobody can read now, each once. */
export const faintLines = (texts: HardToRead[]): string[] => texts.map((t) => untrusted(`${t.pageId} ${t.nodeId} "${t.name}": ${t.message}${t.words ? `; its accent words read in ${t.words}` : t.use ? `; ${t.use} reads there` : '; a calmer background would help'}`, 'checks'));

export const section = (title: string, lines: string[]): string => (lines.length ? `${title}:\n${lines.map((l) => `- ${l}`).join('\n')}` : '');

/**
 * The slides are measured after a change with a design tool. Nothing is taken back: the user asked for it, so the agent
 * hears what is wrong and says or mends it (5.10, rule 1: warn, never forbid).
 */
export async function told(s: LoopState, before: Design, out: Pick<ApplyOutcome, 'applied' | 'opened' | 'skipped'>, wishNote: string, lines: string[], look: 'all' | 'reading' = 'all'): Promise<string> {
  s.skipped.push(...out.skipped);
  const pages = [...new Set([...touchedPages(before, out.applied), ...touchedPages(s.draft.design, out.applied)])];
  const errors = out.applied.length && look === 'all' ? await s.draft.newErrors(pages) : [];
  const named = new Set(errors.filter((e) => e.check === 'contrast').map((e) => e.nodeId));
  const faint = out.applied.length ? (await s.draft.newHardToRead(pages)).filter((t) => !named.has(t.nodeId)) : [];
  const skipped = [...new Set(out.skipped.map((k) => describeSkipped(k, before)))];
  return [
    out.applied.length ? '' : 'Nothing changed.',
    ...lines, openedLine(out), wishNote,
    section('Skipped', skipped),
    section('Hard to read now', faintLines(faint)),
    section('Not right on the slides now. Mend it, or say it when the user wants it this way', errors.map((e) => untrusted(`${e.pageId} ${e.check} ${e.nodeId} "${e.nodeName}": ${e.message}`, 'checks'))),
  ].filter(Boolean).join('\n\n');
}

/** The slides an argument means, or why it means none. */
export function pagesOf(design: Design, ids: string[] | null): { ids: string[] } | { why: string } {
  const all = design.pages.map((p) => p.id);
  if (!ids?.length) return { ids: all };
  const unknown = ids.find((id) => !all.includes(id));
  return unknown ? { why: `There is no slide "${unknown}". The slides are ${all.join(', ')}.` } : { ids: all.filter((id) => ids.includes(id)) };
}
export const slideNames = (design: Design, ids: string[]): string => (ids.length === design.pages.length ? 'all slides' : ids.map((id) => `slide ${design.pages.findIndex((p) => p.id === id) + 1} (${id})`).join(', '));
