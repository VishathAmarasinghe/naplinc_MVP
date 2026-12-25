import { esc, fieldAttr, itemAttr, style } from '../common.ts';
import { paintOf, partPaints, wordsOn, type Paint } from '../charts/colors.ts';
import { markOf, TABLE_ROWS_MAX, TABLE_STYLES, TableDataSchema, TableRowSchema, type TableData, type TableStyle } from '../tables/data.ts';
import { tableSample } from '../tables/samples.ts';
import type { BlockDef } from '../types.ts';

/** One table in one of six styles. The style changes the look only: every style draws every table. */

type Column = TableData['columns'][number];

const HEAD = 'font-family:var(--font-secondary);font-weight:var(--weight-secondary)';
const faint = (by: number) => `color-mix(in srgb, currentColor ${by}%, transparent)`;
const tint = (p: Paint, by: number) => `color-mix(in srgb, ${p.css} ${by}%, transparent)`;

function mark(kind: 'yes' | 'no', size: number, p: Paint | null): string {
  const s = Math.round(size * 1.45);
  const line = p ? wordsOn(p) : 'currentColor';
  const d = kind === 'yes' ? 'M7 12.5 L10.7 16 L17 8.8' : 'M8.2 8.2 L15.8 15.8 M15.8 8.2 L8.2 15.8';
  return `<svg viewBox="0 0 24 24" width="${s}" height="${s}" role="img" aria-label="${kind === 'yes' ? 'Yes' : 'No'}"${style('display:inline-block;vertical-align:middle')}>`
    + `<circle cx="12" cy="12" r="${p ? 12 : 11}"${style(p ? `fill:${p.css}` : 'fill:none;stroke:currentColor;stroke-opacity:0.35;stroke-width:2')}></circle>`
    + `<path d="${d}" fill="none" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"${style(`stroke:${line}`, p ? '' : 'stroke-opacity:0.75')}></path></svg>`;
}

export const table: BlockDef<TableData> = {
  name: 'table',
  designs: TABLE_STYLES.map((s) => s.id) as unknown as readonly [TableStyle, ...TableStyle[]],
  description: 'A table of up to six columns and ten rows, in six styles.',
  schema: TableDataSchema,
  lists: { rows: { min: 1, max: TABLE_ROWS_MAX, item: TableRowSchema } },
  editor: [],
  sample: tableSample('plain'),
  texts: (data) => [
    ...(data.head ? data.columns.map((c) => c.name) : []),
    ...data.rows.map((r) => r.cells.map((c) => ({ yes: 'yes', no: 'no' }[markOf(c) as string] ?? c)).filter(Boolean).join(': ')),
    ...(data.note ? [data.note] : []),
  ].filter(Boolean),
  render(data, design, env) {
    const look = design as TableStyle;
    const main = data.color ? paintOf(data.color, env) : partPaints(1, env)[0]!;
    const { columns, rows, size, space, corners } = data;
    const side = look === 'plain' || look === 'prices' ? 12 : 20;
    const grid = `display:grid;grid-template-columns:${columns.map((c) => `minmax(0,${c.width ?? 1}fr)`).join(' ')}`;
    const last = rows.length - 1;
    const filledHead = look === 'header' || look === 'striped';
    const strongAt = (c: Column) => !!c.strong && look !== 'schedule';

    /** The marked column is one block of colour from the first to the last row. */
    const onStrong = (c: Column, first: boolean, end: boolean) => (strongAt(c) ? `background:${main.css};color:${wordsOn(main)};${first ? `border-top-left-radius:${corners}px;border-top-right-radius:${corners}px;` : ''}${end ? `border-bottom-left-radius:${corners}px;border-bottom-right-radius:${corners}px` : ''}` : '');
    const cell = (c: Column, html: string, field: string, ...more: string[]) => `<div${field ? fieldAttr(field) : ''}${style(`padding:${space}px ${side}px;min-width:0;overflow-wrap:anywhere;text-align:${c.align ?? 'left'}`, 'display:flex;flex-direction:column;justify-content:center', ...more)}><span>${html}</span></div>`;

    const head = data.head ? `<div${style(grid, HEAD, filledHead ? `background:${main.css};color:${wordsOn(main)};border-radius:${corners}px` : '', look === 'plain' || look === 'prices' ? `border-bottom:4px solid ${main.css}` : '', look === 'schedule' ? 'opacity:0.8' : '')}>`
      // On a header that is filled already, the marked column needs no colour of its own.
      + columns.map((c, i) => cell(c, esc(c.name), `columns.${i}.name`, filledHead ? '' : onStrong(c, true, false))).join('') + '</div>' : '';

    const body = rows.map((r, y) => {
      const line = look === 'plain' || look === 'header' || look === 'comparison' ? (y < last ? `border-bottom:2px solid ${faint(16)}` : '')
        : look === 'prices' ? (y < last ? `border-bottom:3px dotted ${faint(34)}` : '')
          : look === 'striped' ? (y % 2 ? '' : `background:${tint(main, 12)};border-radius:${corners}px`)
            : `background:${tint(main, 12)};border-radius:${corners}px;overflow:hidden`;
      const cells = columns.map((c, x) => {
        const text = r.cells[x] ?? '';
        const kind = markOf(text) ?? (look === 'comparison' && x > 0 && /^(yes|no)$/i.test(text.trim()) ? (text.trim().toLowerCase() as 'yes' | 'no') : null);
        const strong = strongAt(c);
        // On the marked column the tick is turned around, so that it does not vanish in its colour.
        const html = kind ? mark(kind, size, kind === 'no' ? null : strong ? paintOf(wordsOn(main), env) : main) : esc(text);
        return cell(c, html, `rows.${y}.cells.${x}`,
          onStrong(c, !data.head && y === 0, y === last),
          strong && !filledHead ? HEAD : '',
          look === 'schedule' && x === 0 ? `${HEAD};background:${main.css};color:${wordsOn(main)}` : '',
          (look === 'comparison' && x === 0) || (look === 'prices' && x === columns.length - 1 && x > 0) ? HEAD : '');
      }).join('');
      return `<div${itemAttr(r.id)}${style(grid, line)}>${cells}</div>`;
    }).join('');
    const note = data.note ? `<div${fieldAttr('note')}${style('opacity:0.8;margin-top:22px')}>${esc(data.note)}</div>` : '';
    return `<div${style('width:100%', `font-family:var(--font-body);font-weight:var(--weight-body);font-size:${size}px;line-height:1.25`, data.ink ? `color:${paintOf(data.ink, env).css}` : '')}>`
      + `${head}<div${style('display:flex;flex-direction:column', `gap:${look === 'schedule' ? 12 : 0}px`, look === 'schedule' && head ? 'margin-top:4px' : '')}>${body}</div>${note}</div>`;
  },
};
