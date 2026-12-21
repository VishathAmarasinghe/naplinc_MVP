import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, test } from 'vitest';
import { writeFakeReport } from './score-fixtures.ts';
import { scoreReportCli } from './score-report.ts';
import { scoreSheetCli } from './score-sheet.ts';
import { scoreSummary, type ScoreKey, type ScoresFile } from '@vb/agent';

const dirs: string[] = [];
afterEach(async () => { for (const d of dirs.splice(0)) await rm(d, { recursive: true, force: true }); });

type Pick3<T> = [T, T, T];
type Plan = Record<string, Record<string, { q: Pick3<number>; p: Pick3<boolean>; f: Pick3<string> }>>;
/** Two labels scored blind in one sheet; scores.json answers by (label, scenario, concept). */
async function scoredSheet(plan: Plan) {
  const root = await mkdtemp(join(tmpdir(), 'vb-score-'));
  dirs.push(root);
  await writeFakeReport(join(root, 'a'), 'v3-baseline', { R1: { first: 50000, all: 90000, usd: 0.02 }, R10: { first: 70000, all: 120000, usd: 0.05, timeouts: 1 } });
  await writeFakeReport(join(root, 'b'), 'v4-p2', { R1: { first: 30000, all: 60000, usd: 0.03 }, R10: { first: 40000, all: 70000, usd: 0.04 } });
  const sheet = join(root, 'sheet');
  await scoreSheetCli([join(root, 'a'), join(root, 'b'), '--out', sheet, '--seed', '5'], { print: () => {} });
  const key = JSON.parse(await readFile(join(sheet, 'key.json'), 'utf8'));
  const scores: Record<string, unknown> = {};
  for (const [id, k] of Object.entries(key.items) as [string, { label: string; scenarioId: string; conceptId: string }][]) {
    const i = Number(k.conceptId.slice(1)) - 1;
    const s = plan[k.label]![k.scenarioId]!;
    scores[id] = { quality: s.q[i], postable: s.p[i], family: s.f[i], note: '' };
  }
  return { sheet, key, scores };
}

const PLAN: Plan = {
  'v3-baseline': {
    R1: { q: [3, 3, 2], p: [false, false, false], f: ['stacked-rows', 'stacked-rows', 'stacked-rows'] },
    R10: { q: [4, 3, 3], p: [true, false, false], f: ['stacked-rows', 'grid', 'stacked-rows'] },
  },
  'v4-p2': {
    R1: { q: [5, 4, 4], p: [true, true, false], f: ['type-poster', 'split', 'diagram'] },
    R10: { q: [4, 4, 3], p: [true, false, false], f: ['hero-number', 'timeline-path', 'type-poster'] },
  },
};

test('score report: per label quality, postable, inputs, families per run, times and cost, held to the v4 targets (PLAN P0.2)', async () => {
  const { sheet, key, scores } = await scoredSheet(PLAN);
  await writeFile(join(sheet, 'scores.json'), JSON.stringify({ version: 1, sheetId: key.sheetId, savedAt: 'now', scores }));
  const lines: string[] = [];
  expect(await scoreReportCli([sheet], { print: (l) => lines.push(l) })).toBe(0);
  const md = await readFile(join(sheet, 'score-report.md'), 'utf8');
  expect(lines.join('\n')).toContain(md.trim());
  expect(md).toContain('| Measure | v3-baseline | v4-p2 | Target |');
  expect(md).toContain('| Concepts scored | 6 of 6 | 6 of 6 |  |');
  expect(md).toContain('| Average quality (1–5) | 3.00 ✗ | 4.00 ✓ | ≥ 4.0 |');
  expect(md).toContain('| Would post as is | 17% | 50% |  |');
  expect(md).toContain('| Inputs with a postable concept | 1 of 2 ✗ | 2 of 2 ✓ | ≥ 7 of 10 |');
  expect(md).toContain('| Families per run | 1.50 ✗ | 3.00 ✓ | ≥ 2.5 |');
  expect(md).toContain('| First concept p50 / p90 | 50.0 s / 70.0 s ✗ | 30.0 s / 40.0 s ✓ | ≤ 45 s / 75 s |');
  expect(md).toContain('| All concepts p50 / p90 | 90.0 s / 120.0 s ✗ | 60.0 s / 70.0 s ✓ | ≤ 75 s / 110 s |');
  expect(md).toContain('| Cost per run p50 / p90 | $0.0200 / $0.0500 ✓ | $0.0300 / $0.0400 ✓ | ≤ $0.20 |');
  expect(md).toContain('| Model timeouts | 1 ✗ | 0 ✓ | 0 |');
  expect(md).toContain('| R1 | 2.7 · 0/3 · stacked-rows | 4.3 · 2/3 · type-poster, split, diagram |');
  const json = JSON.parse(await readFile(join(sheet, 'score-report.json'), 'utf8'));
  expect(json.map((r: { label: string; averageQuality: number }) => [r.label, r.averageQuality])).toEqual([['v3-baseline', 3], ['v4-p2', 4]]);
});

test('partly scored sheets count what was answered; a scores file from another sheet or none at all is refused', async () => {
  const { sheet, key, scores } = await scoredSheet(PLAN);
  const partial = Object.fromEntries(Object.entries(scores).map(([id, s], i) => [id, i % 2 ? { quality: null, postable: null, family: null, note: '' } : s]));
  const file = join(sheet, 'downloaded.json');
  await writeFile(file, JSON.stringify({ version: 1, sheetId: key.sheetId, savedAt: 'now', scores: partial }));
  const lines: string[] = [];
  expect(await scoreReportCli([sheet, '--scores', file], { print: (l) => lines.push(l) })).toBe(0);
  expect(lines.join('\n')).toMatch(/\| Concepts scored \| \d of 6 \| \d of 6 \|/);
  const out: string[] = [];
  expect(await scoreReportCli([sheet], { print: (l) => out.push(l) })).toBe(2);
  expect(out.join('\n')).toMatch(/No valid scores file/);
  await writeFile(join(sheet, 'scores.json'), JSON.stringify({ version: 1, sheetId: 'other', savedAt: 'now', scores: {} }));
  expect(await scoreReportCli([sheet], { print: (l) => out.push(l) })).toBe(2);
  expect(out.join('\n')).toMatch(/belongs to sheet other/);
});

test('families per scenario are listed in concept order, whatever order the blind sheet shuffled them into', () => {
  const item = (conceptId: string) => ({ label: 'x', key: conceptId, scenarioId: 'R1', runId: 'r1', projectId: 'p1', conceptId });
  const fam = { c1: 'type-poster', c2: 'split', c3: 'diagram' } as const;
  for (const order of [['c3', 'c1', 'c2'], ['c2', 'c3', 'c1'], ['c1', 'c2', 'c3']]) {
    const key: ScoreKey = { version: 1, sheetId: 's', seed: 1, createdAt: '', reports: [{ label: 'x', dir: 'd' }], items: Object.fromEntries(order.map((c) => [`id-${c}`, item(c)])) };
    const scores: ScoresFile = { version: 1, sheetId: 's', savedAt: '', scores: Object.fromEntries(order.map((c) => [`id-${c}`, { quality: 3, postable: false, family: fam[c as keyof typeof fam], note: '' }])) };
    expect(scoreSummary(key, scores, {})[0]!.byScenario[0]!.families, order.join()).toEqual(['type-poster', 'split', 'diagram']);
  }
});
