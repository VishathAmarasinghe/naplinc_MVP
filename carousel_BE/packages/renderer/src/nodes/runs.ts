import type { Run } from '@vb/schema';
import { resolveValue } from '../css.ts';
import { escapeAttr, escapeHtml } from '../escape.ts';

/** How each mark looks (the round-trip baseline styles model `data-mark` spans the same way). */
export const MARK_CSS = {
  accent: 'color:var(--accent)',
  primary: 'background:var(--accent);color:var(--on-accent);padding:0 0.15em;box-decoration-break:clone;-webkit-box-decoration-break:clone',
} as const;

/** Escaped text with line breaks as `<br>`. */
export const textHtml = (text: string) => escapeHtml(text).replace(/\r?\n/g, '<br>');

/** One span per run (plain runs too, so editing can map DOM back to runs). */
export function renderRuns(runs: Run[]): string {
  return runs.map((run) => {
    const css: string[] = [];
    if (run.mark) css.push(MARK_CSS[run.mark]);
    if (run.bold) css.push('font-weight:700');
    if (run.italic) css.push('font-style:italic');
    if (run.color) css.push(`color:${resolveValue(run.color)}`);
    const mark = run.mark ? ` data-mark="${run.mark}"` : '';
    const style = css.length ? ` style="${escapeAttr(css.join(';'))}"` : '';
    return `<span${mark}${style}>${textHtml(run.text)}</span>`;
  }).join('');
}

/** SVG `<text>`: plain escaped text, marks ignored (Build decision 11). */
export const plainRuns = (runs: Run[]) => escapeHtml(runs.map((r) => r.text).join(''));
