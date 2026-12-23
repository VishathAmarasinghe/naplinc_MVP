import { z } from 'zod';
import { esc, fieldAttr, headingFont, iconBox, itemAttr, itemId, list, maxWords, style, whenFill } from '../common.ts';
import type { BlockDef, BlockEnv } from '../types.ts';

const w = maxWords(12);
const point = z.object({ id: itemId, icon: z.string(), title: w, text: w }).strict();
const check = z.object({ id: itemId, text: w }).strict();
const schema = z.object({
  points: list(point, 3, 3),
  panel: z.object({ title: w, items: list(check, 1, 4) }).strict(),
  takeaway: z.object({ icon: z.string(), title: w, text: w }).strict(),
}).strict();
type Data = z.infer<typeof schema>;

const titleCss = (env: BlockEnv) => [headingFont(env), `font-size:${env.brand.typeScale.lead}px`, 'font-weight:700;line-height:1.15'];

export const twoColumnBrief: BlockDef<Data> = {
  name: 'twoColumnBrief',
  designs: ['panelRight'],
  description: 'A dense one-page brief: three icon points on the left, a checklist panel on the right (title and one to four checks) and a takeaway bar across the bottom. Every text field is at most 12 words.',
  schema,
  lists: { points: { min: 3, max: 3, item: point }, 'panel.items': { min: 1, max: 4, item: check } },
  editor: [
    { path: 'title', label: 'Point title', kind: 'text', list: 'points' },
    { path: 'text', label: 'Point text', kind: 'text', list: 'points' },
    { path: 'icon', label: 'Point icon', kind: 'icon', list: 'points' },
    { path: 'panel.title', label: 'Panel title', kind: 'text' },
    { path: 'text', label: 'Check', kind: 'text', list: 'panel.items' },
    { path: 'takeaway.title', label: 'Takeaway title', kind: 'text' },
    { path: 'takeaway.text', label: 'Takeaway text', kind: 'text' },
  ],
  fixedIcons: ['tabler:check'],
  sample: {
    points: [
      { id: 'q1', icon: 'tabler:clock', title: 'Saves time', text: 'Two hours back every week.' },
      { id: 'q2', icon: 'tabler:shield-check', title: 'Fewer errors', text: 'No more copy and paste slips.' },
      { id: 'q3', icon: 'tabler:users', title: 'Team sees it', text: 'One shared view of the numbers.' },
    ],
    panel: { title: 'Before you start', items: [{ id: 'k1', text: 'List the steps' }, { id: 'k2', text: 'Pick one owner' }] },
    takeaway: { icon: 'tabler:bulb', title: 'Start small', text: 'Automate one task, then the next.' },
  },
  render(data, _design, env) {
    const body = `font-size:${env.brand.typeScale.body}px`;
    const points = data.points.map((p, i) => `<div${itemAttr(p.id)}${style('display:flex;align-items:flex-start;gap:20px')}>`
      + iconBox(env, p.icon, 56, '$accent')
      + `<div${style('display:flex;flex-direction:column;gap:4px;min-width:0')}><div${fieldAttr(`points.${i}.title`)}${style(...titleCss(env))}>${esc(p.title)}</div>`
      + `<div${fieldAttr(`points.${i}.text`)}${style(body, 'color:var(--ink-muted)')}>${esc(p.text)}</div></div></div>`).join('');
    const checks = data.panel.items.map((c, i) => `<div${itemAttr(c.id)}${style('display:flex;align-items:flex-start;gap:12px')}>`
      + iconBox(env, 'tabler:check', 32, '$accent') + `<span${fieldAttr(`panel.items.${i}.text`)}${style(body)}>${esc(c.text)}</span></div>`).join('');
    const panel = `<div${style('display:flex;flex-direction:column;gap:20px;padding:32px;background:var(--panel)', whenFill(env, 'justify-content:center'), `border-radius:${env.brand.radius.medium}px`)}>`
      + `<div${fieldAttr('panel.title')}${style(...titleCss(env))}>${esc(data.panel.title)}</div>${checks}</div>`;
    const t = data.takeaway;
    const takeaway = `<div${style('display:flex;align-items:center;gap:24px;padding:28px 32px;background:var(--accent);color:var(--on-accent)', `border-radius:${env.brand.radius.medium}px`)}>`
      + iconBox(env, t.icon, 56, '$on-accent')
      + `<div${style('display:flex;flex-direction:column;gap:4px;min-width:0')}><div${fieldAttr('takeaway.title')}${style(...titleCss(env))}>${esc(t.title)}</div>`
      + `<div${fieldAttr('takeaway.text')}${style(body)}>${esc(t.text)}</div></div></div>`;
    return `<div${style('display:flex;flex-direction:column;gap:32px;width:100%', whenFill(env, 'flex:1'))}>`
      + `<div${style(`display:grid;grid-template-columns:1.3fr 1fr;gap:32px;align-items:${whenFill(env, 'stretch', 'start')}`, whenFill(env, 'flex:1'))}><div${style('display:flex;flex-direction:column;gap:28px', whenFill(env, 'justify-content:space-around'))}>${points}</div>${panel}</div>${takeaway}</div>`;
  },
};
