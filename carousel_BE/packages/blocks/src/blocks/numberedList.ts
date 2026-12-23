import { z } from 'zod';
import { css, esc, fieldAttr, headingFont, itemAttr, itemId, list, style, text, whenFill } from '../common.ts';
import type { BlockDef } from '../types.ts';

const item = z.object({ id: itemId, title: text(40), text: text(100) }).strict();
const schema = z.object({ items: list(item, 2, 5) }).strict();
type Data = z.infer<typeof schema>;

export const numberedList: BlockDef<Data> = {
  name: 'numberedList',
  designs: ['cards'],
  description: 'Two to five numbered cards (01, 02 …), each with a title (40 characters) and a sentence (100 characters), for tips, reasons or rules where the count matters.',
  schema,
  lists: { items: { min: 2, max: 5, item } },
  editor: [
    { path: 'title', label: 'Title', kind: 'text', list: 'items' },
    { path: 'text', label: 'Text', kind: 'text', list: 'items' },
  ],
  sample: {
    items: [
      { id: 'l1', title: 'Pick one task', text: 'Choose the job you repeat every week.' },
      { id: 'l2', title: 'Write the steps', text: 'List every click before you automate anything.' },
    ],
  },
  render(data, _design, env) {
    const accent = css(env.palette[0] ?? '$accent');
    const rows = data.items.map((it, i) => `<div${itemAttr(it.id)}${style(`display:flex;align-items:${whenFill(env, 'center', 'flex-start')};gap:28px;padding:${whenFill(env, '16px', '28px')} 32px;background:var(--panel)`, whenFill(env, 'flex:1'), `border-radius:${env.brand.radius.medium}px`)}>`
      + `<div${style(headingFont(env), `font-size:${env.brand.typeScale.h2}px`, 'font-weight:700;line-height:1;flex:none', `color:${accent}`)}>${String(i + 1).padStart(2, '0')}</div>`
      + `<div${style('display:flex;flex-direction:column;gap:6px;min-width:0')}>`
      + `<div${fieldAttr(`items.${i}.title`)}${style(headingFont(env), `font-size:${env.brand.typeScale.h3}px`, 'font-weight:700;line-height:1.1')}>${esc(it.title)}</div>`
      + `<div${fieldAttr(`items.${i}.text`)}${style(`font-size:${env.brand.typeScale.body}px`, 'color:var(--ink-muted)')}>${esc(it.text)}</div></div></div>`).join('');
    return `<div${style('display:flex;flex-direction:column;gap:20px;width:100%', whenFill(env, 'flex:1'))}>${rows}</div>`;
  },
};
