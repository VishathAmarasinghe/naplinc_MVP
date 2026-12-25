import type { Run } from '@vb/schema';

/** What a run looks like, without its words. */
type Look = Omit<Run, 'text'>;
/** A new run, and what of the old look its words take over where they stay: what the model did not decide. */
export type NewRun = { run: Run; keep: readonly (keyof Look)[] };

const WORD = /\S+/g;
type Word = { word: string; look: Look };
const plain = (w: string) => w.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '') || w;

function wordsOf(runs: Run[]): Word[] {
  const out: (Word & { end: number })[] = [];
  let at = 0;
  for (const { text, ...look } of runs) {
    for (const m of text.matchAll(WORD)) {
      const start = at + m.index;
      const last = out.at(-1);
      // One word in two runs ("un" + "do"): it has the look of its first letters.
      if (last && last.end === start) { last.word += m[0]; last.end += m[0].length; } else out.push({ word: m[0], look, end: start + m[0].length });
    }
    at += text.length;
  }
  return out;
}

/** For every new word the old one it is, or -1: the longest row of words that are in both, in the same order. */
function same(before: string[], after: string[]): number[] {
  const best = Array.from({ length: before.length + 1 }, () => new Array<number>(after.length + 1).fill(0));
  for (let i = before.length - 1; i >= 0; i--) for (let j = after.length - 1; j >= 0; j--) best[i]![j] = before[i] === after[j] ? best[i + 1]![j + 1]! + 1 : Math.max(best[i + 1]![j]!, best[i]![j + 1]!);
  const out = new Array<number>(after.length).fill(-1);
  for (let i = 0, j = 0; i < before.length && j < after.length;) {
    if (before[i] === after[j]) out[j++] = i++;
    else if (best[i + 1]![j]! >= best[i]![j + 1]!) i++;
    else j++;
  }
  return out;
}

/** New words for a text: the colour, line or highlight a person gave single words stays on those that are still there. */
export function keepFormat(before: Run[], next: NewRun[]): Run[] {
  const old = wordsOf(before);
  if (!old.some((w) => Object.keys(w.look).length)) return next.map((n) => n.run);
  const all = next.flatMap(({ run }) => [...run.text.matchAll(WORD)].map((m) => plain(m[0])));
  const from = same(old.map((w) => plain(w.word)), all);
  const out: Run[] = [];
  const add = (text: string, look: Look) => {
    const last = out.at(-1);
    if (!text) return;
    if (last) { const { text: t, ...l } = last; if (JSON.stringify(l) === JSON.stringify(look)) { last.text = t + text; return; } }
    out.push({ text, ...look });
  };
  let k = 0;
  for (const { run, keep } of next) {
    const { text, ...own } = run;
    let at = 0;
    let was: { index: number; look: Look } | null = null;
    for (const m of text.matchAll(WORD)) {
      const index = from[k++]!;
      const look: Look = { ...own };
      if (index >= 0) for (const f of keep) { const v = old[index]!.look[f]; if (v !== undefined && look[f] === undefined) (look as Record<string, unknown>)[f] = v; }
      // The space between two words that stood together belongs to what they share.
      const joined = was && index >= 0 && was.index === index - 1 && JSON.stringify(was.look) === JSON.stringify(look);
      add(text.slice(at, m.index), joined ? look : own);
      add(m[0], look);
      at = m.index + m[0].length;
      was = { index, look };
    }
    add(text.slice(at), own);
  }
  return out;
}
