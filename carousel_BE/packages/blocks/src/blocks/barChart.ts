import { z } from 'zod';
import { css, esc, fieldAttr, itemAttr, itemId, list, pct, style, text, whenFill } from '../common.ts';
import type { BlockDef } from '../types.ts';

const item = z.object({ id: itemId, label: text(20), value: z.number().min(0) }).strict();
const schema = z.object({ items: list(item, 2, 8), unit: text(6), caption: text(120).nullable() }).strict();
type Data = z.infer<typeof schema>;

const PLOT_H = 420;
/** Tallest bar: the plot height less room for the value label above it. */
const BAR_MAX = 360;

export const barChart: BlockDef<Data> = {
  name: 'barChart',
  designs: ['vertical', 'horizontal'],
  description: 'A bar chart of two to eight labelled values scaled to the largest, with each value and unit printed on its bar and an optional caption (use it for the source). vertical suits time series; horizontal suits long labels.',
  schema,
  lists: { items: { min: 2, max: 8, item } },
  editor: [
    { path: 'label', label: 'Label', kind: 'text', list: 'items' },
    { path: 'value', label: 'Value', kind: 'number', list: 'items' },
    { path: 'unit', label: 'Unit', kind: 'text' },
    { path: 'caption', label: 'Caption', kind: 'text' },
  ],
  sample: {
    items: [{ id: 'b1', label: '2023', value: 12 }, { id: 'b2', label: '2024', value: 19 }, { id: 'b3', label: '2025', value: 31 }],
    unit: 'k', caption: 'Monthly readers',
  },
  render(data, design, env) {
    const max = Math.max(...data.items.map((i) => i.value));
    const size = env.brand.typeScale.caption;
    const color = (i: number) => css(env.palette[i % env.palette.length] ?? '$accent');
    const value = (v: number) => `${esc(String(v))}${esc(data.unit)}`;
    let plot: string;
    /** Room a filling chart has over its own plot height. */
    const extra = env.fill ? 200 : 0;
    if (design === 'horizontal') {
      plot = data.items.map((it, i) => `<div${itemAttr(it.id)}${style('display:grid;grid-template-columns:200px 1fr;align-items:center;gap:20px', `font-size:${size}px`)}>`
        + `<span${fieldAttr(`items.${i}.label`)}${style('text-align:right')}>${esc(it.label)}</span>`
        + `<div${style('display:flex;align-items:center;gap:12px')}><div${style(`width:${pct(it.value, max)}%`, `height:${whenFill(env, '72px', '40px')};border-radius:8px`, `background:${color(i)}`)}></div>`
        + `<span${style('font-weight:700;white-space:nowrap')}>${value(it.value)}</span></div></div>`).join('');
      plot = `<div${style('display:flex;flex-direction:column;gap:20px;width:100%', whenFill(env, 'flex:1;justify-content:space-around'))}>${plot}</div>`;
    } else {
      plot = data.items.map((it, i) => `<div${itemAttr(it.id)}${style('flex:1;display:flex;flex-direction:column;align-items:center;gap:12px;min-width:0', `font-size:${size}px`)}>`
        + `<div${style(`height:${PLOT_H + extra}px`, 'width:100%;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:8px')}>`
        + `<span${style('font-weight:700')}>${value(it.value)}</span>`
        + `<div${style(`height:${Math.round((pct(it.value, max) / 100) * (BAR_MAX + extra))}px;flex:none`, 'width:100%;max-width:120px;border-radius:8px 8px 0 0', `background:${color(i)}`)}></div></div>`
        + `<span${fieldAttr(`items.${i}.label`)}>${esc(it.label)}</span></div>`).join('');
      plot = `<div${style('display:flex;align-items:flex-end;gap:24px;width:100%', whenFill(env, 'flex:1'))}>${plot}</div>`;
    }
    const caption = data.caption === null ? '' : `<div${fieldAttr('caption')}${style(`font-size:${size}px`, 'color:var(--ink-muted)')}>${esc(data.caption)}</div>`;
    return `<div${style('display:flex;flex-direction:column;gap:24px;width:100%', whenFill(env, `flex:1;padding:40px;background:var(--panel);border-radius:${env.brand.radius.medium}px`))}>${plot}${caption}</div>`;
  },
};
