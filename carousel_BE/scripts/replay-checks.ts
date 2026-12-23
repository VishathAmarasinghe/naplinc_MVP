// Re-measure saved designs with the real measurer and run the composition checks of today's code on them (vb4 P1.1 and
// P1.2 "Done when": every design where a box hides an empty run is flagged, and no other). Reads only; writes the report
// to --out when given.
//
//   npx tsx scripts/replay-checks.ts                     every project in workspace/projects
//   npx tsx scripts/replay-checks.ts review-g1 scenario-r10 --out /tmp/replay.txt
//   npx tsx scripts/replay-checks.ts --checks fill,largestGap,hollowPanel
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRuntime, measureDesign, type Runtime } from '@vb/agent';
import { runCompositionChecks, type CheckMode } from '@vb/checks';
import { DesignSchema, type CheckItem, type Design } from '@vb/schema';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const DEFAULT_CHECKS = ['fill', 'largestGap', 'hollowPanel'] as const;

/** One saved design to replay: a concept's final (generation) or a version saved by a chat edit (edit). */
export type ReplayTarget = { projectId: string; label: string; file: string; mode: CheckMode; archetype?: string };

const readJson = async (file: string): Promise<unknown> => JSON.parse(await readFile(file, 'utf8'));
const exists = async (dir: string) => readdir(dir).then(() => true, () => false);

/** The saved designs of the projects whose folder name contains one of `filters` (all when empty), in a stable order. */
export async function replayTargets(workspace: string, filters: string[] = []): Promise<ReplayTarget[]> {
  const projectsDir = join(workspace, 'projects');
  const projects = (await readdir(projectsDir).catch(() => [])).filter((p) => !filters.length || filters.some((f) => p.includes(f))).sort();
  const out: ReplayTarget[] = [];
  for (const projectId of projects) {
    const dir = join(projectsDir, projectId);
    const conceptsDir = join(dir, 'concepts');
    for (const c of (await exists(conceptsDir) ? await readdir(conceptsDir) : []).sort()) {
      const file = join(conceptsDir, c, 'design.json');
      if (!(await readFile(file).then(() => true, () => false))) continue;
      const concept = await readJson(join(conceptsDir, c, 'concept.json')).catch(() => null) as { archetype?: string; direction?: { family?: string } } | null;
      // v4 concepts carry a family (vb4 P2.1), v3 ones an archetype; both pick the balanced-layout rule.
      const layout = concept?.direction?.family ?? concept?.archetype;
      out.push({ projectId, label: `concept ${c}`, file, mode: 'generation', ...(layout ? { archetype: layout } : {}) });
    }
    // Versions an agent saved after the concept was picked are chat edits.
    const versionsDir = join(dir, 'versions');
    for (const v of (await exists(versionsDir) ? await readdir(versionsDir) : []).filter((f) => /^\d+\.json$/.test(f)).sort()) {
      const meta = await readJson(join(versionsDir, v.replace('.json', '.meta.json'))).catch(() => null) as { author?: string; label?: string } | null;
      if (meta?.author !== 'agent' || /^Concept /.test(meta.label ?? '')) continue;
      out.push({ projectId, label: `version ${v.replace('.json', '')} (${(meta.label ?? '').slice(0, 50)})`, file: join(versionsDir, v), mode: 'edit' });
    }
  }
  return out;
}

/** The composition problems of the chosen kinds on one saved design, measured now. */
export async function replayOne(rt: Runtime, t: ReplayTarget, checks: readonly string[] = DEFAULT_CHECKS): Promise<CheckItem[]> {
  const design: Design = DesignSchema.parse(await readJson(t.file));
  const measured = await measureDesign(rt, t.projectId, design);
  return design.pages.flatMap((p) => {
    const m = measured[p.id]?.m;
    return m ? runCompositionChecks(design, p.id, m, { mode: t.mode, ...(t.archetype ? { archetype: t.archetype } : {}) }) : [];
  }).filter((i) => checks.includes(i.check));
}

export type ReplayRow = { target: ReplayTarget; items: CheckItem[]; error?: string };

/** One line per design, then one per problem, then the totals. */
export function formatReplay(rows: ReplayRow[]): string {
  const lines: string[] = [];
  const tally = new Map<string, number>();
  for (const r of rows) {
    const head = `${r.target.projectId} · ${r.target.label}${r.target.archetype ? ` · ${r.target.archetype}` : ''} · ${r.target.mode}`;
    if (r.error) { lines.push(`${head}: could not replay (${r.error})`); continue; }
    lines.push(`${head}: ${r.items.length ? `${r.items.length} problem${r.items.length === 1 ? '' : 's'}` : 'clean'}`);
    for (const i of r.items) {
      lines.push(`  ${i.pageId} ${i.severity} ${i.check}: ${i.message}`);
      tally.set(`${i.check} ${i.severity}`, (tally.get(`${i.check} ${i.severity}`) ?? 0) + 1);
    }
  }
  const flagged = rows.filter((r) => r.items.length).length;
  lines.push('', `${rows.length} designs, ${flagged} flagged${[...tally].length ? `: ${[...tally].sort().map(([k, n]) => `${k} ×${n}`).join(', ')}` : ''}`);
  return lines.join('\n');
}

export async function replayCli(argv: string[], opts: { workspace?: string; print?: (l: string) => void; runtime?: Runtime } = {}): Promise<number> {
  const print = opts.print ?? console.log;
  const out = argv.includes('--out') ? argv[argv.indexOf('--out') + 1] : undefined;
  const checksArg = argv.includes('--checks') ? argv[argv.indexOf('--checks') + 1] : undefined;
  const checks = checksArg ? checksArg.split(',').map((c) => c.trim()).filter(Boolean) : [...DEFAULT_CHECKS];
  const filters = argv.filter((a, i) => !a.startsWith('--') && argv[i - 1] !== '--out' && argv[i - 1] !== '--checks');
  const workspace = resolve(opts.workspace ?? join(ROOT, 'workspace'));
  const targets = await replayTargets(workspace, filters);
  if (!targets.length) { print(`No saved designs match ${filters.join(' ') || '(all)'} in ${join(workspace, 'projects')}`); return 2; }
  // Measuring needs no model: a runtime whose model refuses keeps a replay from ever spending money.
  const rt = opts.runtime ?? await createRuntime({ workspace, chatFactory: () => { throw new Error('replay-checks never calls a model'); } });
  const rows: ReplayRow[] = [];
  try {
    for (const t of targets) {
      try { rows.push({ target: t, items: await replayOne(rt, t, checks) }); }
      catch (e) { rows.push({ target: t, items: [], error: (e as Error).message.split('\n')[0]!.slice(0, 160) }); }
    }
  } finally { if (!opts.runtime) await rt.measurer.close(); }
  const text = formatReplay(rows);
  if (out) { await writeFile(out, `${text}\n`); print(text.split('\n').at(-1)!); print(`Report: ${out}`); }
  else print(text);
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await replayCli(process.argv.slice(2));
}
