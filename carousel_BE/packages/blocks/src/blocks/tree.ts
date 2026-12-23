import { z } from 'zod';
import { css, esc, itemAttr, itemId, style, text, whenFill } from '../common.ts';
import type { BlockDef, BlockEnv } from '../types.ts';

export type TreeItem = { id: string; label: string; dashed: boolean; children: TreeItem[] };

const treeItem: z.ZodType<TreeItem> = z.lazy(() =>
  z.object({ id: itemId, label: text(24), dashed: z.boolean(), children: z.array(treeItem) }).strict(),
);

const depth = (t: TreeItem): number => 1 + Math.max(0, ...t.children.map(depth));
const leaves = (t: TreeItem): number => (t.children.length === 0 ? 1 : t.children.reduce((n, c) => n + leaves(c), 0));

const schema = z.object({ root: treeItem }).strict().superRefine((d, ctx) => {
  if (depth(d.root) > 3) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'tree: at most 3 levels' });
  else if (leaves(d.root) > 5) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'tree: at most 5 leaves' });
});
type Data = z.infer<typeof schema>;

const GAP_H = 80;
const VIEW_W = 1000;

/** Items per level, top to bottom, with each item's parent index in the level above. */
function levels(root: TreeItem): { item: TreeItem; parent: number }[][] {
  const out: { item: TreeItem; parent: number }[][] = [[{ item: root, parent: -1 }]];
  while (true) {
    const next = out[out.length - 1]!.flatMap((e, i) => e.item.children.map((c) => ({ item: c, parent: i })));
    if (next.length === 0) return out;
    out.push(next);
  }
}

/** Centre of column k of n on the 0–1000 connector scale (columns are equal). */
const centre = (k: number, n: number) => Math.round(((k + 0.5) / n) * VIEW_W * 100) / 100;

function row(level: { item: TreeItem }[], env: BlockEnv, accent: string): string {
  const cells = level.map(({ item }) => `<div${style('display:flex;justify-content:center;min-width:0;padding:0 8px')}>`
    + `<div${itemAttr(item.id)}${style('padding:16px 24px;background:var(--panel);text-align:center', `border-radius:${env.brand.radius.small}px`, `border:3px ${item.dashed ? 'dashed' : 'solid'} ${accent}`, `font-size:${env.brand.typeScale.caption}px`, 'font-weight:600')}>${esc(item.label)}</div></div>`).join('');
  return `<div${style(`display:grid;grid-template-columns:repeat(${level.length},1fr)`)}>${cells}</div>`;
}

function connectors(upper: number, lower: { item: TreeItem; parent: number }[], accent: string, env: BlockEnv): string {
  const lines = lower.map((e, k) => `<line x1="${centre(e.parent, upper)}" y1="0" x2="${centre(k, lower.length)}" y2="${GAP_H}" stroke-width="3" vector-effect="non-scaling-stroke"`
    + `${e.item.dashed ? ' stroke-dasharray="10 10"' : ''}${style(`stroke:${accent}`)}></line>`).join('');
  return `<svg viewBox="0 0 ${VIEW_W} ${GAP_H}" preserveAspectRatio="none" width="100%" height="${GAP_H}"${style('display:block', whenFill(env, `flex:1;min-height:${GAP_H}px`))}>${lines}</svg>`;
}

export const tree: BlockDef<Data> = {
  name: 'tree',
  designs: ['orgChart'],
  description: 'A small hierarchy drawn top-down with connector lines: an org chart, a decision split or a system and its parts. At most 3 levels and 5 leaves; labels at most 24 characters; mark an optional or planned branch with dashed: true.',
  schema,
  lists: { 'root.children': { min: 0, max: 5, item: treeItem } },
  limitsNote: 'at most 3 levels and 5 leaves',
  editor: [{ path: 'root.label', label: 'Top label', kind: 'text' }],
  sample: {
    root: {
      id: 'r1', label: 'Your agent', dashed: false, children: [
        { id: 'r2', label: 'Reads email', dashed: false, children: [] },
        { id: 'r3', label: 'Updates CRM', dashed: false, children: [] },
        { id: 'r4', label: 'Drafts replies', dashed: true, children: [] },
      ],
    },
  },
  render(data, _design, env) {
    const accent = css(env.palette[0] ?? '$accent');
    const ls = levels(data.root);
    let html = row(ls[0]!, env, accent);
    for (let i = 1; i < ls.length; i++) html += connectors(ls[i - 1]!.length, ls[i]!, accent, env) + row(ls[i]!, env, accent);
    return `<div${style('display:flex;flex-direction:column;width:100%', whenFill(env, 'flex:1'))}>${html}</div>`;
  },
};
