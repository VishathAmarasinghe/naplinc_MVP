import { z } from 'zod';
import { css, esc, fieldAttr, style, text, whenFill } from '../common.ts';
import type { BlockDef } from '../types.ts';

const schema = z.object({ percent: z.number().int().min(0).max(100), label: text(80).nullable() }).strict();
type Data = z.infer<typeof schema>;

export const dotGrid: BlockDef<Data> = {
  name: 'dotGrid',
  designs: ['grid100'],
  description: 'A 10 by 10 grid of 100 dots with the first `percent` dots filled, to make a whole-number percentage feel concrete ("38 in 100"). Optional label under the grid.',
  schema,
  lists: {},
  editor: [
    { path: 'percent', label: 'Percent', kind: 'percent' },
    { path: 'label', label: 'Label', kind: 'text' },
  ],
  sample: { percent: 38, label: '38 in 100 people said yes' },
  render(data, _design, env) {
    const on = css(env.palette[0] ?? '$accent');
    let dots = '';
    for (let i = 0; i < 100; i++) {
      const filled = i < data.percent;
      dots += `<span data-dot="${filled ? 1 : 0}"${style('aspect-ratio:1;border-radius:50%', filled ? `background:${on}` : 'background:var(--ink-muted);opacity:0.25')}></span>`;
    }
    const grid = `<div${style('display:grid;grid-template-columns:repeat(10,1fr);gap:12px;width:100%', whenFill(env, 'max-width:680px;margin:0 auto'))}>${dots}</div>`;
    const label = data.label === null ? '' : `<div${fieldAttr('label')}${style(`font-size:${env.brand.typeScale.lead}px`)}>${esc(data.label)}</div>`;
    return `<div${style('display:flex;flex-direction:column;gap:24px;width:100%', whenFill(env, `flex:1;justify-content:center;padding:40px;background:var(--panel);border-radius:${env.brand.radius.medium}px`))}>${grid}${label}</div>`;
  },
};
