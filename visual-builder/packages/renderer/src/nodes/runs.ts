import type { ListKind, Run } from '@vb/schema';
import { resolveValue } from '../css.ts';
import { escapeAttr, escapeHtml } from '../escape.ts';

/** How each mark looks (the round-trip baseline styles model `data-mark` spans the same way). */
export const MARK_CSS = {
  accent: 'color:var(--accent)',
  primary: 'background:var(--accent);color:var(--on-accent);padding:0 0.15em;box-decoration-break:clone;-webkit-box-decoration-break:clone',
} as const;

/** Escaped text with line breaks as `<br>`. */
export const textHtml = (text: string) => escapeHtml(text).replace(/\r?\n/g, '<br>');

const em = (v: number) => (v ? `${Math.round(v * 1000) / 1000}em` : '0');

/** One span per run (plain runs too, so editing can map DOM back to runs). */
export function renderRuns(runs: Run[]): string {
  return runs.map((run) => {
    const css: string[] = [];
    if (run.mark) css.push(MARK_CSS[run.mark]);
    if (run.bold) css.push('font-weight:700');
    if (run.italic) css.push('font-style:italic');
    if (run.highlight) {
      const { color, radius, spread } = run.highlight;
      css.push(`background:${resolveValue(color)};border-radius:${em(radius * 0.006)};padding:${em(spread * 0.0025)} ${em(spread * 0.005)};box-decoration-break:clone;-webkit-box-decoration-break:clone`);
    }
    if (run.color) css.push(`color:${resolveValue(run.color)}`);
    if (run.underline || run.strike) css.push(`text-decoration:${[run.underline && 'underline', run.strike && 'line-through'].filter(Boolean).join(' ')}`);
    const mark = run.mark ? ` data-mark="${run.mark}"` : '';
    const style = css.length ? ` style="${escapeAttr(css.join(';'))}"` : '';
    return `<span${mark}${style}>${textHtml(run.text)}</span>`;
  }).join('');
}

/** The runs of each line. */
export function linesOf(runs: Run[]): Run[][] {
  const lines: Run[][] = [[]];
  for (const run of runs) {
    run.text.split(/\r?\n/).forEach((text, i) => {
      if (i) lines.push([]);
      if (text) lines.at(-1)!.push({ ...run, text });
    });
  }
  return lines;
}

const LIST_CSS: Record<ListKind, string> = { bullet: 'disc', number: 'decimal' };
/** Every line as an item with its sign. In a centred text the sign stands at the words, not at the edge of the box. */
export function renderList(runs: Run[], kind: ListKind, align: string | undefined): string {
  const inside = align === 'center' || align === 'right' || align === 'end';
  const css = `display:list-item;list-style:${LIST_CSS[kind]} ${inside ? 'inside' : `outside;margin-left:${kind === 'number' ? 1.5 : 1.1}em`}`;
  return linesOf(runs).map((line) => `<span data-vb-line style="${css}">${line.length ? renderRuns(line) : '<br>'}</span>`).join('');
}

/** SVG `<text>`: plain escaped text, marks ignored (Build decision 11). */
export const plainRuns = (runs: Run[]) => escapeHtml(runs.map((r) => r.text).join(''));
