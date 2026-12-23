import { z } from 'zod';
import { css, esc, fieldAttr, itemAttr, itemId, list, pct, style, text, whenFill } from '../common.ts';
import type { BlockDef } from '../types.ts';

const item = z.object({ id: itemId, label: text(30), value: z.number().min(0) }).strict();
const schema = z.object({ items: list(item, 2, 6), unit: text(6) }).strict();
type Data = z.infer<typeof schema>;

export const compare: BlockDef<Data> = {
  name: 'compare',
  designs: ['bars'],
  description: 'Two to six labelled values shown as horizontal bars scaled to the largest, for a quick side-by-side comparison ("before 12h, after 3h"). unit is appended to each value.',
  schema,
  lists: { items: { min: 2, max: 6, item } },
  editor: [
    { path: 'label', label: 'Label', kind: 'text', list: 'items' },
    { path: 'value', label: 'Value', kind: 'number', list: 'items' },
    { path: 'unit', label: 'Unit', kind: 'text' },
  ],
  sample: { items: [{ id: 'c1', label: 'Manual', value: 12 }, { id: 'c2', label: 'Automated', value: 3 }], unit: 'h' },
  render(data, _design, env) {
    const max = Math.max(...data.items.map((i) => i.value));
    const size = env.brand.typeScale.body;
    const rows = data.items.map((it, i) => {
      const color = css(env.palette[i % env.palette.length] ?? '$accent');
      return `<div${itemAttr(it.id)}${style('display:flex;flex-direction:column;gap:8px')}>`
        + `<div${style('display:flex;justify-content:space-between;gap:16px', `font-size:${size}px`)}>`
        + `<span${fieldAttr(`items.${i}.label`)}>${esc(it.label)}</span><span${style('font-weight:700')}>${esc(String(it.value))}${esc(data.unit)}</span></div>`
        + `<div${style(`height:${whenFill(env, '64px', '28px')};border-radius:14px;background:color-mix(in srgb, var(--ink-muted) 20%, transparent)`)}>`
        + `<div${style(`width:${pct(it.value, max)}%`, 'height:100%;border-radius:14px', `background:${color}`)}></div></div></div>`;
    }).join('');
    return `<div${style('display:flex;flex-direction:column;gap:28px;width:100%', whenFill(env, `flex:1;justify-content:space-around;padding:40px;background:var(--panel);border-radius:${env.brand.radius.medium}px`))}>${rows}</div>`;
  },
};
