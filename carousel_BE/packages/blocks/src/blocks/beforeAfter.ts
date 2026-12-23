import { z } from 'zod';
import { esc, fieldAttr, headingFont, iconBox, itemAttr, itemId, list, style, text, whenFill } from '../common.ts';
import type { BlockDef, BlockEnv } from '../types.ts';

const point = z.object({ id: itemId, text: text(60) }).strict();
const side = z.object({ title: text(30), points: list(point, 1, 3) }).strict();
const schema = z.object({ before: side, after: side }).strict();
type Data = z.infer<typeof schema>;

function panel(key: 'before' | 'after', s: Data['before'], env: BlockEnv): string {
  const after = key === 'after';
  const mark = after ? '$accent' : '$ink-muted';
  const pts = s.points.map((p, i) => `<div${itemAttr(p.id)}${style('display:flex;align-items:flex-start;gap:16px')}>`
    + iconBox(env, after ? 'tabler:check' : 'tabler:x', 36, mark)
    + `<span${fieldAttr(`${key}.points.${i}.text`)}${style(`font-size:${env.brand.typeScale.body}px`)}>${esc(p.text)}</span></div>`).join('');
  const box = `display:flex;flex-direction:column;gap:24px;padding:36px;flex:1;min-width:0;border-radius:${env.brand.radius.medium}px`;
  const look = after ? 'background:var(--panel);border:3px solid var(--accent)' : 'border:3px solid var(--ink-muted)';
  return `<div data-side="${key}"${style(box, whenFill(env, 'justify-content:center;gap:40px'), look)}>`
    + `<div${fieldAttr(`${key}.title`)}${style(headingFont(env), `font-size:${env.brand.typeScale.h3}px`, 'font-weight:700;line-height:1.1', after ? 'color:var(--accent)' : 'color:var(--ink-muted)')}>${esc(s.title)}</div>${pts}</div>`;
}

export const beforeAfter: BlockDef<Data> = {
  name: 'beforeAfter',
  designs: ['twoPanels'],
  description: 'Two panels side by side: how things are before (muted, with crosses) and after (highlighted, with ticks). Each has a title (30 characters) and one to three points (60 characters each).',
  schema,
  lists: { 'before.points': { min: 1, max: 3, item: point }, 'after.points': { min: 1, max: 3, item: point } },
  editor: [
    { path: 'before.title', label: 'Before title', kind: 'text' },
    { path: 'text', label: 'Before point', kind: 'text', list: 'before.points' },
    { path: 'after.title', label: 'After title', kind: 'text' },
    { path: 'text', label: 'After point', kind: 'text', list: 'after.points' },
  ],
  fixedIcons: ['tabler:check', 'tabler:x'],
  sample: {
    before: { title: 'Before', points: [{ id: 'x1', text: 'Copy data by hand every Monday' }, { id: 'x2', text: 'Errors found weeks later' }] },
    after: { title: 'After', points: [{ id: 'y1', text: 'A script runs at 7am' }, { id: 'y2', text: 'Errors flagged the same day' }] },
  },
  render(data, _design, env) {
    return `<div${style('display:flex;gap:32px;width:100%', whenFill(env, 'flex:1'))}>${panel('before', data.before, env)}${panel('after', data.after, env)}</div>`;
  },
};
