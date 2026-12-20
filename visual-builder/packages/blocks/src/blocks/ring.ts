import { z } from 'zod';
import { css, esc, fieldAttr, headingFont, style, text, whenFill } from '../common.ts';
import type { BlockDef } from '../types.ts';

const schema = z.object({ percent: z.number().min(0).max(100), label: text(60).nullable() }).strict();
type Data = z.infer<typeof schema>;

const R = 180;
const SIZE = 400;

export const ring: BlockDef<Data> = {
  name: 'ring',
  designs: ['donut'],
  description: 'A donut ring filled to `percent` with the number in the middle and an optional short label beside it. Good for one share or completion rate.',
  schema,
  lists: {},
  editor: [
    { path: 'percent', label: 'Percent', kind: 'percent' },
    { path: 'label', label: 'Label', kind: 'text' },
  ],
  sample: { percent: 25, label: 'of posts get most of the reach' },
  render(data, _design, env) {
    const circ = 2 * Math.PI * R;
    const dash = `${((data.percent / 100) * circ).toFixed(2)} ${circ.toFixed(2)}`;
    const c = SIZE / 2;
    const svg = `<svg viewBox="0 0 ${SIZE} ${SIZE}" width="100%" height="100%"${style('transform:rotate(-90deg)')}>`
      + `<circle cx="${c}" cy="${c}" r="${R}" fill="none" stroke-width="40"${style('stroke:var(--ink-muted);stroke-opacity:0.2')}></circle>`
      + `<circle cx="${c}" cy="${c}" r="${R}" fill="none" stroke-width="40" stroke-linecap="round" stroke-dasharray="${dash}"${style(`stroke:${css(env.palette[0] ?? '$accent')}`)}></circle></svg>`;
    const number = `<div${style('position:absolute;inset:0;display:flex;align-items:center;justify-content:center', headingFont(env), `font-size:${env.brand.typeScale.display}px`, 'font-weight:700')}>${esc(String(data.percent))}%</div>`;
    const dial = `<div${style(`position:relative;width:${whenFill(env, '520px', '360px')};height:${whenFill(env, '520px', '360px')};flex:none`)}>${svg}${number}</div>`;
    const label = data.label === null ? '' : `<div${fieldAttr('label')}${style(`font-size:${env.brand.typeScale.lead}px`, 'min-width:0')}>${esc(data.label)}</div>`;
    return `<div${style('display:flex;align-items:center;gap:48px;width:100%', whenFill(env, `flex:1;flex-direction:column;justify-content:center;text-align:center;padding:40px;background:var(--panel);border-radius:${env.brand.radius.medium}px`))}>${dial}${label}</div>`;
  },
};
