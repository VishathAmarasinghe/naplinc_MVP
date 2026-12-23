import { z } from 'zod';
import { css, esc, fieldAttr, headingFont, iconBox, itemAttr, itemId, list, style, text, whenFill } from '../common.ts';
import type { BlockDef, BlockEnv } from '../types.ts';

const item = z.object({ id: itemId, title: text(24), text: text(60), icon: z.string() }).strict();
const schema = z.object({ items: list(item, 2, 6) }).strict();
type Data = z.infer<typeof schema>;
type Item = Data['items'][number];

function words(it: Item, i: number, env: BlockEnv, align: string): string {
  return `<div${style('display:flex;flex-direction:column;gap:6px;min-width:0', `text-align:${align}`)}>`
    + `<div${fieldAttr(`items.${i}.title`)}${style(headingFont(env), `font-size:${env.brand.typeScale.h3}px`, 'font-weight:700;line-height:1.1')}>${esc(it.title)}</div>`
    + `<div${fieldAttr(`items.${i}.text`)}${style(`font-size:${env.brand.typeScale.body}px`, 'color:var(--ink-muted)')}>${esc(it.text)}</div></div>`;
}

function circles(data: Data, env: BlockEnv): string {
  const accent = css(env.palette[0] ?? '$accent');
  const rows = data.items.map((it, i) => {
    const side = i % 2 === 0 ? 'left' : 'right';
    const dot = `<div${style('position:relative;width:112px;height:112px;border-radius:50%;display:flex;align-items:center;justify-content:center;flex:none', `background:${accent}`, 'color:var(--on-accent)')}>`
      + iconBox(env, it.icon, 52, '$on-accent')
      + `<span${style('position:absolute;top:-6px;right:-6px;width:40px;height:40px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:var(--bg);color:var(--ink);font-size:20px;font-weight:700', `border:3px solid ${accent}`)}>${i + 1}</span></div>`;
    const cell = words(it, i, env, side === 'left' ? 'right' : 'left');
    return `<div${itemAttr(it.id)} data-side="${side}"${style('display:grid;grid-template-columns:1fr 112px 1fr;align-items:center;gap:32px', whenFill(env, 'flex:1'))}>`
      + (side === 'left' ? `${cell}${dot}<div></div>` : `<div></div>${dot}${cell}`) + '</div>';
  }).join('');
  // From the first circle's centre to the last one's: with rows of equal height, half a row from each end.
  const end = whenFill(env, `${50 / data.items.length}%`, '56px');
  const line = `<div${style(`position:absolute;left:50%;top:${end};bottom:${end};width:4px;transform:translateX(-50%)`, `background:${accent}`, 'opacity:0.4')}></div>`;
  return `<div${style(`position:relative;display:flex;flex-direction:column;gap:${whenFill(env, '0', '40px')};width:100%`, whenFill(env, 'flex:1'))}>${line}${rows}</div>`;
}

function cards(data: Data, env: BlockEnv): string {
  const accent = env.palette[0] ?? '$accent';
  const rows = data.items.map((it, i) => `<div${itemAttr(it.id)}${style(`display:flex;align-items:center;gap:28px;padding:${whenFill(env, '16px', '28px')} 32px;background:var(--panel)`, whenFill(env, 'flex:1'), `border-radius:${env.brand.radius.medium}px`)}>`
    + iconBox(env, it.icon, 64, accent) + words(it, i, env, 'left') + '</div>').join('');
  return `<div${style('display:flex;flex-direction:column;gap:20px;width:100%', whenFill(env, 'flex:1'))}>${rows}</div>`;
}

export const timeline: BlockDef<Data> = {
  name: 'timeline',
  designs: ['circles', 'cards'],
  description: 'Two to six steps in order, each with a short title (24 characters), one line of text (60 characters) and an icon. circles draws numbered icon circles on a vertical line with steps alternating left and right; cards stacks one card per step with the icon at the left.',
  schema,
  lists: { items: { min: 2, max: 6, item } },
  editor: [
    { path: 'title', label: 'Title', kind: 'text', list: 'items' },
    { path: 'text', label: 'Text', kind: 'text', list: 'items' },
    { path: 'icon', label: 'Icon', kind: 'icon', list: 'items' },
  ],
  sample: {
    items: [
      { id: 't1', title: 'Research', text: 'Talk to five real users.', icon: 'tabler:search' },
      { id: 't2', title: 'Build', text: 'Ship the smallest useful thing.', icon: 'tabler:hammer' },
      { id: 't3', title: 'Measure', text: 'Watch what people actually do.', icon: 'tabler:chart-bar' },
    ],
  },
  render(data, design, env) {
    return design === 'cards' ? cards(data, env) : circles(data, env);
  },
};
