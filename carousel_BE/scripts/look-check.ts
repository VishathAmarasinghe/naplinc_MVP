/**
 * Plan "design tools", step A: every palette and every background on the test carousels keeps the words readable, or says
 * which are not. Colours that can be worked out without looking (words and ground both by name of the palette) are worked out
 * a second time here, apart from the pixels, and must agree.
 *   npx tsx scripts/look-check.ts <part> <of> [http://127.0.0.1:5531] [all]
 * With "all" every look goes on every carousel (about 13 minutes in three parts); without, on two of them.
 */
import { ALL_PALETTES, contrastRatio, GRADIENTS, PATTERNS, TEXTURES, walkNodes, type BackgroundLayer, type Design, type ElementNode, type Operation } from '@vb/schema';
import { apply, backgroundOps, paletteOps } from '@vb/ops';

const [part = 0, of = 1] = process.argv.slice(2, 4).map(Number);
const base = process.argv[4] ?? 'http://127.0.0.1:5531';
const call = async <T>(method: string, path: string, body?: unknown): Promise<T> => {
  const res = await fetch(`${base}/api/projects${path}`, { method, headers: { 'content-type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${await res.text()}`);
  return await res.json() as T;
};
type Hard = { pageId: string; nodeId: string; ratio?: number; use: string | null };

const looks: [string, (d: Design) => Operation[]][] = [
  ...ALL_PALETTES.map((p): [string, (d: Design) => Operation[]] => [p.slug, (d) => paletteOps(d, p.slug, p.colors, 'all')]),
  ...([...PATTERNS.map((p) => ({ type: 'pattern', pattern: p.slug, color: '$ink', opacity: 0.15 })), ...GRADIENTS.map((g) => g.layer), ...TEXTURES.map((t) => ({ type: 'texture', texture: t.slug, color: '$ink', opacity: 0.12 }))] as BackgroundLayer[])
    .map((l): [string, (d: Design) => Operation[]] => ['pattern' in l ? l.pattern : 'texture' in l ? l.texture : GRADIENTS.find((g) => g.layer === l)!.slug, (d) => backgroundOps(d, (x) => [...x, l], 'all')]),
];
const names = /^(Real|Template)/;
const all = (await call<{ id: string; name: string }[]>('GET', '')).filter((p) => names.test(p.name) && !/copy/i.test(p.name));
// Two carousels for each look, others for the next one, so that every carousel gets many.
const jobs = looks.flatMap((look, i) => (process.argv[5] === 'all' ? all : [all[i % all.length]!, all[(i + 3) % all.length]!]).map((project) => ({ look, project }))).filter((_, i) => i % of === part);

let [slides, texts, hard, fixable, missed] = [0, 0, 0, 0, 0];
const copies = new Map<string, string>();
const t0 = Date.now();
for (const { look: [name, make], project } of jobs) {
  let id = copies.get(project.id);
  if (!id) copies.set(project.id, id = (await call<{ id: string }>('POST', `/${project.id}/copy`)).id);
  const { design } = await call<{ design: Design }>('GET', `/${id}`);
  const ops = make(design);
  const { design: after } = apply(design, ops, { author: 'user' });
  const saved = await call<{ version: number }>('POST', `/${id}/ops`, { baseVersion: design.version, author: 'user', label: name, ops });
  const answer = await call<{ texts: Hard[] }>('POST', `/${id}/reading`, {});
  const told = new Set(answer.texts.map((t) => t.nodeId));
  for (const page of after.pages) {
    slides++;
    const t = { ...after.tokens, ...page.tokens };
    const plain = page.background.length === 1 && page.background[0]!.type === 'solid' && page.background[0]!.color === '$bg' && !page.root.style?.background;
    for (const node of walkNodes(page.root)) {
      const n = node as ElementNode;
      if (!n.runs?.some((r) => r.text.trim())) continue;
      texts++;
      const color = /^(?:\$|var\(--)([\w-]+)\)?$/.exec(n.style?.color ?? '')?.[1];
      // Straight on the slide, in a colour that is far from readable there, and nobody said so: another part may still lie between.
      if (plain && !n.style?.background && color && t[color] && contrastRatio(t[color], t.bg!) < 2.5 && page.root.children?.includes(node) && !told.has(n.id)) { missed++; console.log(`look at ${project.name} ${page.id} ${n.id} in ${name}`); }
    }
  }
  hard += answer.texts.length;
  fixable += answer.texts.filter((x) => x.use).length;
  await call('POST', `/${id}/undo`, { from: saved.version });
}
for (const id of copies.values()) await call('DELETE', `/${id}`).catch(() => undefined);
console.log(JSON.stringify({ looks: jobs.length, slides, texts, hard, fixable, missed, seconds: Math.round((Date.now() - t0) / 1000) }));
