/**
 * What the warnings of the editor say about finished carousels: a warning on a good slide is a false alarm.
 * With "break" one text of every slide is broken in four ways first: then every one must be found, and most repaired.
 *   npx tsx scripts/look-over.ts <workspace> [word in the name] [break]
 */
import { createRuntime, lookOver } from '@vb/agent';
import { apply } from '@vb/ops';
import { walkNodes, type Design, type ElementNode, type Operation, type Page } from '@vb/schema';
import { resolve } from 'node:path';

const rt = await createRuntime({ workspace: resolve(process.argv[2]!), chatFactory: (() => { throw new Error('no model here'); }) as never });
const WAYS: Record<string, (t: ElementNode, p: Page) => Operation[]> = {
  small: (t) => [{ op: 'set', id: t.id, path: 'style.font-size', value: '14px' }],
  cut: (t) => [{ op: 'set', id: t.id, path: 'style.height', value: '16px' }, { op: 'set', id: t.id, path: 'style.overflow', value: 'hidden' }],
  off: (t) => [{ op: 'set', id: t.id, path: 'move', value: { x: 900, y: 0 } }],
  taller: (t) => [{ op: 'set', id: t.id, path: 'style.font-size', value: '260px' }],
};
const only = process.argv[3] === 'break' ? '' : process.argv[3] ?? '';
if (process.argv.includes('break')) {
  const names: Record<string, string[]> = { small: ['small'], cut: ['cut'], off: ['cut'], taller: ['cut', 'overlap'] };
  const sum: Record<string, { broken: number; found: number; repaired: number }> = {};
  const all = (await rt.store.listProjects()).filter((x) => /^(Real|Template)/.test(x.name) && !/copy/i.test(x.name) && x.name.includes(only));
  await Promise.all(all.flatMap((p) => Object.entries(WAYS).map(async ([way, make]) => {
    const design = await rt.store.loadDesign(p.id);
    const texts = design.pages.map((page) => [page, [...walkNodes(page.root)].find((n) => (n as ElementNode).runs?.length && n.role === 'headline' && (n as ElementNode).tag !== 'text')] as const).filter((x) => x[1]);
    const broken: Design = apply(design, texts.flatMap(([page, t]) => make(t as ElementNode, page)), { author: 'user' }).design;
    const found = await lookOver(rt, p.id, broken);
    const row = sum[way] ??= { broken: 0, found: 0, repaired: 0 };
    for (const [page] of texts) {
      const mine = found.filter((x) => x.pageId === page.id && names[way]!.includes(x.kind));
      row.broken++;
      if (mine.length) row.found++; else console.log(`not found: ${p.name} ${page.id} ${way}`);
      if (mine.length && mine.every((x) => x.fix)) row.repaired++;
    }
  })));
  console.table(sum);
  await rt.measurer.close();
  process.exit(0);
}
const of: Record<string, number> = {};
let [slides, fixable, total] = [0, 0, 0];
for (const p of (await rt.store.listProjects()).filter((x) => /^(Real|Template)/.test(x.name) && !/copy/i.test(x.name) && x.name.includes(only))) {
  const design = await rt.store.loadDesign(p.id);
  const t0 = Date.now();
  const found = await lookOver(rt, p.id, design);
  slides += design.pages.length;
  for (const x of found) {
    const fix = x.fix ? 'fix' : x.colours?.use || x.colours?.words ? 'colour' : '-';
    of[x.kind] = (of[x.kind] ?? 0) + 1;
    total++;
    if (fix !== '-') fixable++;
    console.log(`${p.name} | ${x.pageId} ${x.nodeId} | ${x.kind} | ${x.name}: ${x.message} | ${fix}`);
  }
  console.log(`${p.name}: ${found.length} in ${Date.now() - t0} ms`);
}
console.log({ slides, total, fixable, ...of });
await rt.measurer.close();
