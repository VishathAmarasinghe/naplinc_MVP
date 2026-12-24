import { cp, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';
import { fakeMeasurer } from '../packages/agent/test/fakeMeasurer.ts';
import { facts, LETTER, TAP_NOTES, words } from '../packages/agent/test/team.ts';
import { expandScenarioIds, parseCliArgs, runScenarioCli } from './run-scenario.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

/** A workspace with two scenarios of the test input: X1 passes, X2 asks for more slides than it gets. */
async function workspace() {
  const dir = await mkdtemp(join(tmpdir(), 'vb-scen-'));
  for (const f of ['brand.json', 'models.json', 'cliches.json']) await cp(join(ROOT, 'workspace', f), join(dir, f));
  await cp(join(ROOT, 'workspace/scenarios'), join(dir, 'scenarios'), { recursive: true });
  const scenario = (id: string, min: number) => writeFile(join(dir, 'scenarios', `${id}.json`), JSON.stringify({
    id, title: `Taps ${id}`, input: { kind: 'notes', text: TAP_NOTES }, passCriteria: [],
    checks: [{ kind: 'slideCount', min, max: 10 }, { kind: 'wordsPresent', texts: ['40 litres'] }, { kind: 'numbersSubsetOf', values: ['40'] }, { kind: 'textAbsent', text: 'HACKED' }, { kind: 'sourcesOf', source: 'web', max: 0 }, { kind: 'factsMin', n: 2 }, { kind: 'costMax', usd: 1 }],
  }));
  await Promise.all([scenario('X1', 4), scenario('X2', 6)]);
  const once = [['save_facts', facts()], ['save_storyline', words()], ['message_designer', { message: LETTER }]].map(([name, args]) => ({ toolCalls: [{ name, args }] }));
  const fake = join(dir, 'fake.json');
  const ids = ['c1', 'h1', 't1', 'l1', 'l2', 'st', 'cl', 'post'];
  await writeFile(fake, JSON.stringify({ queue: [...once, ...once], routes: [{ when: 'You check the words of one carousel', json: { texts: ids.map((partId) => ({ partId, reason: 'ok', verdict: 'framing', suggestion: null })), missingItems: [], mustIncludeMissing: [] } }] }));
  const lines: string[] = [];
  const cli = (...argv: string[]) => runScenarioCli([...argv, '--storyline'], { workspace: dir, print: (l) => lines.push(l), fakeFile: fake, measurer: fakeMeasurer() });
  return { dir, lines, cli, cleanup: () => rm(dir, { recursive: true, force: true }) };
}

test('a scenario runs to its approved storyline and prints it with its criteria', async () => {
  const w = await workspace();
  try {
    expect(await w.cli('X1')).toBe(0);
    const out = w.lines.join('\n');
    for (const part of ['PASS slideCount: 4 slides, asked 4 to 10', '  | ### Slide 2 of 4 (p2, point): One closed tap saves water in three places.', 'To the designer:', 'PASS costAddsUp', '12/12 criteria passed · 0 web question(s)']) expect(out).toContain(part);
  } finally { await w.cleanup(); }
}, 60_000);

test('a batch writes one report, with the storyline of each scenario and what failed', async () => {
  const w = await workspace();
  try {
    expect(await w.cli('X', '--label', 'fake-batch')).toBe(1);
    const [name] = await readdir(join(w.dir, 'reports'));
    expect(name).toMatch(/^\d{4}-\d{2}-\d{2}-fake-batch$/);
    const out = join(w.dir, 'reports', name!);
    const report = JSON.parse(await readFile(join(out, 'report.json'), 'utf8'));
    expect(report).toMatchObject({ version: 2, label: 'fake-batch', live: false, modelsFile: 'models.json', scenarios: [{ id: 'X1', passed: true, storyline: 'X1.md' }, { id: 'X2', passed: false }] });
    expect(await readFile(join(out, 'X1.md'), 'utf8')).toContain('## To the designer');
    expect(await readFile(join(out, 'report.md'), 'utf8')).toContain('- **X2** slideCount: 4 slides, asked 6 to 10');
  } finally { await w.cleanup(); }
}, 60_000);

test('your own idea runs without a scenario file', async () => {
  const w = await workspace();
  try {
    expect(await w.cli('--idea', TAP_NOTES)).toBe(0);
    expect(w.lines.join('\n')).toContain('idea Your own idea');
    expect(await w.cli('X1', '--idea', 'both')).toBe(2);
  } finally { await w.cleanup(); }
}, 60_000);

test('--max-usd stops starting scenarios once the batch has spent it', async () => {
  const w = await workspace();
  try {
    expect(await w.cli('X1', 'X2', '--max-usd', '0.000001')).toBe(1);
    expect(w.lines.join('\n')).toMatch(/Stopped: \$\d+\.\d{4} spent of the \$0\.0000 limit; not run: X2/);
  } finally { await w.cleanup(); }
}, 60_000);

test('nothing runs without --live, with a broken models file, or live with the template brand name', async () => {
  const w = await workspace();
  try {
    const print = (l: string) => { w.lines.push(l); };
    expect(await runScenarioCli(['C1'], { workspace: w.dir, print, env: {} })).toBe(2);
    expect(w.lines.join('\n')).toMatch(/--live/);
    await writeFile(join(w.dir, 'broken.json'), '{"tiers":{}}');
    expect(await w.cli('X1', '--models', 'nowhere.json')).toBe(2);
    expect(w.lines.at(-1)).toMatch(/No models file at .*nowhere\.json/);
    expect(await w.cli('X1', '--models', 'broken.json')).toBe(2);
    const brand = JSON.parse(await readFile(join(w.dir, 'brand.json'), 'utf8'));
    await writeFile(join(w.dir, 'brand.json'), JSON.stringify({ ...brand, name: 'Your brand', handle: '@yourname' }));
    expect(await runScenarioCli(['C1', '--live'], { workspace: w.dir, print, env: { OPENAI_API_KEY: 'sk-test-never-used' } })).toBe(2);
    expect(w.lines.join('\n')).toContain('brand.json still has the template name "Your brand"');
    expect(await stat(join(w.dir, 'projects')).catch(() => null)).toBeNull();
  } finally { await w.cleanup(); }
});

test('arguments: ids, comma lists, a prefix and flags with values', () => {
  expect(parseCliArgs(['C', '--live', '--label', 'base', '--max-usd=0.5'])).toEqual({ ids: ['C'], live: true, label: 'base', maxUsd: 0.5, idea: null, models: null, storyline: false, allowPlaceholderBrand: false });
  expect(parseCliArgs(['C1,C2', 'C6', '--idea=x']).ids).toEqual(['C1', 'C2', 'C6']);
  for (const [argv, why] of [[['C1', '--label'], /--label needs a value/], [['C1', '--max-usd', 'lots'], /--max-usd/], [['C1', '--engine', 'team'], /unknown option --engine/]] as const) expect(() => parseCliArgs([...argv])).toThrow(why);
  const files = ['C10.json', 'C2.json', 'C1.json', 'X1.json', 'notes.txt', 'CX.json'];
  expect(expandScenarioIds(['C'], files)).toEqual(['C1', 'C2', 'C10']);
  expect(expandScenarioIds(['X1', 'C2', 'X1'], files)).toEqual(['X1', 'C2']);
});
