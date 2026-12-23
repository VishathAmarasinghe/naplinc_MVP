import { z } from 'zod';
import { css, esc, fieldAttr, headingFont, iconBox, style, text, whenFill } from '../common.ts';
import type { BlockDef } from '../types.ts';

const schema = z.object({ value: text(8), label: text(80), icon: z.string().nullable() }).strict();
type Data = z.infer<typeof schema>;

export const bigStat: BlockDef<Data> = {
  name: 'bigStat',
  designs: ['iconLeft', 'plain'],
  description: 'One large number with a short label, for the single most important figure on a page. iconLeft adds an icon before the number; plain is the number and label only. value is at most 8 characters (for example "38%" or "2.4x").',
  schema,
  lists: {},
  editor: [
    { path: 'value', label: 'Value', kind: 'text' },
    { path: 'label', label: 'Label', kind: 'text' },
    { path: 'icon', label: 'Icon', kind: 'icon' },
  ],
  sample: { value: '38%', label: 'of teams automate one task first', icon: 'tabler:trending-up' },
  render(data, design, env) {
    const scale = env.brand.typeScale;
    const color = env.palette[0] ?? '$accent';
    const numbers = `<div${style('display:flex;flex-direction:column;gap:8px;min-width:0')}>`
      + `<div${fieldAttr('value')}${style(headingFont(env), `font-size:${scale.hero}px`, 'font-weight:700;line-height:1', `color:${css(color)}`)}>${esc(data.value)}</div>`
      + `<div${fieldAttr('label')}${style(`font-size:${scale.lead}px`, 'line-height:1.25')}>${esc(data.label)}</div></div>`;
    const icon = design === 'iconLeft' && data.icon ? iconBox(env, data.icon, scale.hero, color) : '';
    return `<div${style('display:flex;align-items:center;gap:32px;width:100%', whenFill(env, `flex:1;padding:56px;background:var(--panel);border-radius:${env.brand.radius.medium}px`))}>${icon}${numbers}</div>`;
  },
};
