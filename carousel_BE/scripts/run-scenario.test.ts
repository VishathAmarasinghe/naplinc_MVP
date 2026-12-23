import { cp, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';
import { fakeMeasurer } from '../packages/agent/test/fakeMeasurer.ts';
import { expandScenarioIds, parseCliArgs, runScenarioCli } from './run-scenario.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FAKE = join(ROOT, 'apps/server/test/fixtures/fake-edit.json');
const FAKE_SCENARIOS = join(ROOT, 'packages/agent/fixtures/fake-scenarios.json');

async function workspace(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'vb-scen-'));
  for (const f of ['brand.json', 'models.json', 'cliches.json']) await cp(join(ROOT, 'workspace', f), join(dir, f));
  await cp(join(ROOT, 'workspace/scenarios'), join(dir, 'scenarios'), { recursive: true });
  return dir;
}

test('run-scenario S1 with fake model prints 2/2 criteria passed', async () => {
  const dir = await workspace();
  const lines: string[] = [];
  try {
    const code = await runScenarioCli(['S1'], { workspace: dir, print: (l) => lines.push(l), fakeFile: FAKE, measurer: fakeMeasurer() });
    expect(lines.join('\n')).toContain('PASS conceptCount: 3 of 3 concepts have a design');
    expect(lines.at(-1)).toMatch(/^2\/2 criteria passed · \$\d+\.\d{4} · \d+\.\d s$/);
    expect(code).toBe(0);
  } finally { await rm(dir, { recursive: true, force: true }); }
}, 60_000);

test('run-scenario S23 restarts the runtime at approve_brief and the run continues', async () => {
  const dir = await workspace();
  const lines: string[] = [];
  try {
    const code = await runScenarioCli(['S23'], { workspace: dir, print: (l) => lines.push(l), fakeFile: FAKE, measurer: fakeMeasurer() });
    expect(lines.join('\n')).toContain('restarting at approve_brief');
    expect(lines.join('\n')).toContain('PASS resumedAfterRestart');
    expect(code).toBe(0);
  } finally { await rm(dir, { recursive: true, force: true }); }
}, 60_000);

test('run-scenario refuses to call the real model without --live', async () => {
  const lines: string[] = [];
  const code = await runScenarioCli(['S1'], { workspace: await workspace(), print: (l) => lines.push(l) });
  expect(code).toBe(2);
  expect(lines.join('\n')).toMatch(/--live/);
});

test('run-scenario S20: a restyle the model fails is a failed criterion, not a crash', async () => {
  const dir = await workspace();
  const lines: string[] = [];
  try {
    // The fake script has no restyle route, so the restyle call gets an unparseable answer.
    const code = await runScenarioCli(['S20'], { workspace: dir, print: (l) => lines.push(l), fakeFile: FAKE, measurer: fakeMeasurer() });
    expect(lines.join('\n')).toContain('FAIL inventoryUnchanged: no restyled version was saved');
    expect(lines.join('\n')).toMatch(/restyle failed: .*not valid JSON/);
    expect(code).toBe(1);
  } finally { await rm(dir, { recursive: true, force: true }); }
}, 60_000);

test('arguments: ids, a prefix, comma lists and flags with values', () => {
  expect(parseCliArgs(['R', '--live', '--label', 'v3-baseline', '--max-usd=0.5'])).toEqual({ ids: ['R'], live: true, label: 'v3-baseline', maxUsd: 0.5, engine: 'classic', models: null, skill: null, allowPlaceholderBrand: false });
  expect(parseCliArgs(['R1,R2', 'S6', '--label=x'])).toEqual({ ids: ['R1', 'R2', 'S6'], live: false, label: 'x', maxUsd: null, engine: 'classic', models: null, skill: null, allowPlaceholderBrand: false });
  expect(() => parseCliArgs(['R1', '--label'])).toThrow(/--label needs a value/);
  expect(() => parseCliArgs(['R1', '--max-usd', 'lots'])).toThrow(/--max-usd/);
  expect(parseCliArgs(['R1', '--engine', 'team', '--models=models.terra-design.json'])).toMatchObject({ engine: 'team', models: 'models.terra-design.json' });
  expect(() => parseCliArgs(['R1', '--engine', 'both'])).toThrow(/--engine is classic or team/);
  expect(() => parseCliArgs(['R1', '--models'])).toThrow(/--models needs a value/);
  expect(parseCliArgs(['R1', '--skill', 'art-direction'])).toMatchObject({ skill: 'art-direction' });
  expect(() => parseCliArgs(['R1', '--nope'])).toThrow(/unknown option --nope/);
});

test('a bare prefix runs every scenario with it, in number order', () => {
  const files = ['R10.json', 'R2.json', 'R1.json', 'S1.json', 'R11.json', 'notes.txt', 'RX.json'];
  expect(expandScenarioIds(['R'], files)).toEqual(['R1', 'R2', 'R10', 'R11']);
  expect(expandScenarioIds(['S1', 'R2', 'S1'], files)).toEqual(['S1', 'R2']);
  expect(expandScenarioIds(['Q'], files)).toEqual([]);
});

test('a batch (R1 and the R10 carousel) writes one report: criteria, metrics, a render of every page of every concept (PLAN P0.1)', async () => {
  const dir = await workspace();
  const lines: string[] = [];
  try {
    await runScenarioCli(['R1', 'R10', '--label', 'fake-batch'], { workspace: dir, print: (l) => lines.push(l), fakeFile: FAKE_SCENARIOS, measurer: fakeMeasurer() });
    const reports = await readdir(join(dir, 'reports'));
    expect(reports).toHaveLength(1);
    expect(reports[0]).toMatch(/^\d{4}-\d{2}-\d{2}-fake-batch$/);
    const out = join(dir, 'reports', reports[0]!);
    expect(lines.join('\n')).toContain(`Report: ${join(out, 'report.md')}`);
    const report = JSON.parse(await readFile(join(out, 'report.json'), 'utf8'));
    expect(report).toMatchObject({ version: 1, label: 'fake-batch', live: false, engine: 'classic', modelsFile: 'models.json' });
    expect(report.scenarios.map((s: { id: string }) => s.id)).toEqual(['R1', 'R10']);
    const [r1, r10] = report.scenarios;
    expect(r1).toMatchObject({ platform: 'linkedin', format: 'single', input: expect.stringContaining('Start with the seams') });
    expect(r10).toMatchObject({ format: 'carousel', pages: 5 });
    expect(r10.criteria).toContainEqual({ kind: 'pageCount', pass: true, detail: 'c1: 5, c2: 5, c3: 5' });
    expect(r1.criteria.map((c: { kind: string }) => c.kind)).toEqual(['conceptCount', 'noCheckErrors', 'itemsPresent', 'claimCheck', 'numbersSubsetOf', 'costMax']);
    expect(r1.criteria.find((c: { kind: string }) => c.kind === 'claimCheck').detail).toMatch(/^\d+ texts: /);
    for (const s of [r1, r10]) {
      expect(s.runs).toHaveLength(1);
      expect(s.runs[0].metrics).toMatchObject({ status: 'done', mode: 'batch', timings: { conceptsShown: 3, firstConceptMs: expect.any(Number), allConceptsMs: expect.any(Number) } });
      expect(s.concepts.map((c: { conceptId: string }) => c.conceptId)).toEqual(['c1', 'c2', 'c3']);
    }
    expect(r10.concepts[0]).toMatchObject({ status: 'ready', pages: 5, family: 'type-poster', headline: expect.any(String) });
    expect(r10.concepts[0].renders).toEqual([1, 2, 3, 4, 5].map((n) => `renders/R10/1-c1-p${n}.png`));
    expect(r1.concepts[2].renders).toEqual(['renders/R1/1-c3-p1.png']);
    for (const c of [...r1.concepts, ...r10.concepts]) for (const f of c.renders) expect((await stat(join(out, f))).size, f).toBeGreaterThan(0);
    const md = await readFile(join(out, 'report.md'), 'utf8');
    expect(md).toContain('# Scenario batch: fake-batch');
    expect(md).toMatch(/First concept from Continue \| p50 [\d.]+ s \| p90 [\d.]+ s/);
    expect(md).toContain('| R10 |');
  } finally { await rm(dir, { recursive: true, force: true }); }
}, 120_000);

test('--max-usd stops starting scenarios once the batch has spent it', async () => {
  const dir = await workspace();
  const lines: string[] = [];
  try {
    const code = await runScenarioCli(['R1', 'R3', '--max-usd', '0.000001'], { workspace: dir, print: (l) => lines.push(l), fakeFile: FAKE_SCENARIOS, measurer: fakeMeasurer() });
    expect(lines.join('\n')).toMatch(/Stopped: \$\d+\.\d{4} spent of the \$0\.0000 limit; not run: R3/);
    const [name] = await readdir(join(dir, 'reports'));
    expect(name).toMatch(/-batch$/);
    const report = JSON.parse(await readFile(join(dir, 'reports', name!, 'report.json'), 'utf8'));
    expect(report.scenarios.map((s: { id: string }) => s.id)).toEqual(['R1']);
    expect(report.skipped).toEqual(['R3']);
    expect(code).toBe(1);
  } finally { await rm(dir, { recursive: true, force: true }); }
}, 120_000);

test('a live run refuses the template brand name ("Your brand") unless asked to allow it (vb4 P1.7)', async () => {
  const dir = await workspace();
  const lines: string[] = [];
  try {
    const brand = JSON.parse(await readFile(join(dir, 'brand.json'), 'utf8'));
    await writeFile(join(dir, 'brand.json'), JSON.stringify({ ...brand, name: 'Your brand', handle: '@yourname' }));
    const code = await runScenarioCli(['R1', '--live'], { workspace: dir, print: (l) => lines.push(l), env: { OPENAI_API_KEY: 'sk-test-never-used' } });
    expect(code).toBe(2);
    expect(lines.join('\n')).toContain('brand.json still has the template name "Your brand"');
    expect(parseCliArgs(['R1', '--live', '--allow-placeholder-brand'])).toMatchObject({ live: true, allowPlaceholderBrand: true });
    expect(parseCliArgs(['R1']).allowPlaceholderBrand).toBe(false);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('--models runs on another models file and the report names it (two-agent plan, phase 0)', async () => {
  const dir = await workspace();
  await cp(join(ROOT, 'workspace/models.terra-design.json'), join(dir, 'models.terra-design.json'));
  const lines: string[] = [];
  try {
    await runScenarioCli(['R1', '--label', 'terra', '--models', 'models.terra-design.json'], { workspace: dir, print: (l) => lines.push(l), fakeFile: FAKE_SCENARIOS, measurer: fakeMeasurer() });
    expect(lines.join('\n')).toContain('Engine classic · models.terra-design.json: strong gpt-6.1-terra, cheap gpt-6-luna');
    const [name] = await readdir(join(dir, 'reports'));
    const report = JSON.parse(await readFile(join(dir, 'reports', name!, 'report.json'), 'utf8'));
    expect(report).toMatchObject({ engine: 'classic', modelsFile: 'models.terra-design.json', models: { strong: 'gpt-6.1-terra', cheap: 'gpt-6-luna' } });
    expect(await readFile(join(dir, 'reports', name!, 'report.md'), 'utf8')).toContain('engine: classic · models (models.terra-design.json): strong gpt-6.1-terra');
    // The runtime used the file, not only the report: the drawing calls are terra's, the others luna's.
    const run = report.scenarios[0].runs[0];
    const trace = (await readFile(join(dir, 'projects', run.projectId, 'runs', run.runId, 'trace.jsonl'), 'utf8')).trim().split('\n').map((l) => JSON.parse(l) as { node: string; model: string; usd: number });
    const models = (node: string) => [...new Set(trace.filter((t) => t.node === node).map((t) => t.model))];
    expect([models('design'), models('brief')]).toEqual([['gpt-6.1-terra'], ['gpt-6-luna']]);
    // Phase 0 is done when the total of a run is the sum of its trace.
    expect(report.scenarios[0].costUsd).toBeCloseTo(trace.reduce((a, t) => a + t.usd, 0), 6);
  } finally { await rm(dir, { recursive: true, force: true }); }
}, 120_000);

test('a models file that is missing or invalid, and a carousel on the team engine, stop before any run', async () => {
  const dir = await workspace();
  const lines: string[] = [];
  const cli = (...argv: string[]) => runScenarioCli([argv.includes('team') ? 'R10' : 'R1', ...argv], { workspace: dir, print: (l) => lines.push(l), fakeFile: FAKE_SCENARIOS, measurer: fakeMeasurer() });
  try {
    await writeFile(join(dir, 'broken.json'), '{"tiers":{}}');
    expect(await cli('--models', 'nowhere.json')).toBe(2);
    expect(lines.at(-1)).toMatch(/No models file at .*nowhere\.json/);
    expect(await cli('--models', 'broken.json')).toBe(2);
    expect(await cli('--engine', 'team')).toBe(2);
    expect(lines.at(-1)).toMatch(/--engine team makes single posts only: leave out R10/);
    expect(await cli('--skill', 'nope')).toBe(2);
    expect(lines.at(-1)).toMatch(/No skill "nope"/);
    expect(await stat(join(dir, 'projects')).catch(() => null)).toBeNull();
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('--engine team runs from the words to one finished design, and prints the hand-over and what the designer saw', async () => {
  const dir = await workspace();
  const lines: string[] = [];
  const script = join(dir, 'team.json');
  const seen = 'The number leads and the two reasons stand quietly under it, so the order is clear at a glance on a phone.';
  const direction = (over: object) => ({
    idea: 'A day with one hour cut out', postType: 'statement', strategy: 'data', headlineId: 'h1', mainVisual: 'A day as a bar with a gap', whatItExplains: 'An hour is gone', background: 'one flat colour, because the gap must be seen',
    textDesign: 'headline 96', markedWords: 'an hour', footer: 'brand and handle under a thin line', family: 'hero-number', theme: 'night', material: 'number', imageBrief: null, wireframe: '+--+', ...over,
  });
  const page = '<div data-name="Page" style="position:relative;width:1080px;height:1350px"><h1 data-name="Headline" data-role="headline" style="font-size:96px">61% of engineers lose an hour a day</h1><p data-name="One" style="font-size:44px">Builds</p><p data-name="Two" style="font-size:44px">Reviews</p><p data-name="Source" data-role="source" style="font-size:28px">Source: internal developer survey</p></div>';
  try {
    const quote = '61% of engineers said they lose at least one hour a day to waiting: for builds, reviews or test environments.';
    const text = (id: string, words: string, kind: string, factIds: string[] = []) => ({ id, text: words, kind, required: true, factIds, note: '' });
    await writeFile(script, JSON.stringify({
      queue: [
        { toolCalls: [{ name: 'save_facts', args: { facts: [{ claim: '61% of engineers lose an hour a day to waiting', quote, sourceId: 's1', paragraphId: 'p2' }], conflicts: [], sourceRoles: [{ sourceId: 's1', role: 'original' }] } }] },
        { toolCalls: [{ name: 'save_copy', args: {
          audience: 'Engineering leads', coreMessage: 'Waiting takes an hour a day from most engineers.', angle: 'a cost nobody plans for', tone: 'plain', contentShape: 'single-number', topicTags: ['engineering'],
          headline: text('h1', '61% of engineers lose an hour a day', 'headline', ['f1']), headlineOptions: [], texts: [text('l1', 'Builds', 'label'), text('l2', 'Reviews', 'label'), text('s1', 'Source: internal developer survey', 'source')], groups: [],
          showable: [{ what: 'A working day with one hour cut out', labelIds: ['l1', 'l2'], factIds: ['f1'], note: '' }], callToAction: null, mustInclude: ['61%'], priorities: 'The number first.',
        } }] },
        { toolCalls: [{ name: 'message_designer', args: { message: 'This is for leads who never see waiting on a roadmap. The number is the message, so give it the page; I would show a day with one hour cut out of it, and the reasons beside the gap.' } }] },
        { toolCalls: [{ name: 'plan_directions', args: { directions: [
          direction({ backgroundKind: 'flat' }), direction({ backgroundKind: 'light', idea: 'Reviews and builds as two queues at a door', postType: 'explainer', strategy: 'mapping', family: 'diagram', theme: 'light', material: 'diagram' }), direction({ backgroundKind: 'texture', idea: 'A calendar beside an hourglass', postType: 'comparison', strategy: 'contrast', family: 'split', theme: 'accent', material: 'icons' }),
        ] } }] },
        { toolCalls: [{ name: 'draw_page', args: { review: '', layoutPlan: 'number, reasons', html: page, background: [] } }] },
        { toolCalls: [{ name: 'submit_design', args: { review: seen } }] },
        { toolCalls: [{ name: 'submit_design', args: { review: seen } }] },
      ],
      routes: [
        // The saved page's check (its parts by node id) first, then the words' check (by text id).
        { when: 'these parts only (code has judged the others): n', json: { texts: ['n2', 'n3', 'n4', 'n5'].map((partId) => ({ partId, reason: 'ok', verdict: 'framing', suggestion: null })), missingItems: [], mustIncludeMissing: [] } },
        { when: 'You check the words of one social post design', json: { texts: ['h1', 'l1', 'l2', 's1'].map((partId) => ({ partId, reason: 'ok', verdict: 'framing', suggestion: null })), missingItems: [], mustIncludeMissing: [] } },
        // Every polish submits; drafts c2 and c3, made at the same time as c1, each draw one page. c1 comes from the queue.
        { when: 'into the finished post', toolCalls: [{ name: 'submit_design', args: { review: seen } }] },
        ...['c2', 'c3'].map((id) => ({ when: `Direction ${id}:`, replies: [
          { toolCalls: [{ name: 'draw_page', args: { review: '', layoutPlan: 'number, reasons', html: page, background: [] } }] },
          { toolCalls: [{ name: 'submit_design', args: { review: seen } }] },
          { toolCalls: [{ name: 'submit_design', args: { review: seen } }] },
        ] })),
      ],
    }));
    const code = await runScenarioCli(['R5', '--engine', 'team', '--label', 'team'], { workspace: dir, print: (l) => lines.push(l), fakeFile: script, measurer: fakeMeasurer() });
    const out = lines.join('\n');
    expect(out).toContain('Engine team');
    expect(out).toContain('  | [h1] headline: "61% of engineers lose an hour a day" (f1)');
    // The two agents' own criteria, then R5's checks that apply to them.
    for (const kind of ['drafted', 'polished', 'saved', 'claimCheck', 'sourceLabelIncludes']) expect(out).toContain(`  PASS ${kind}:`);
    expect(out).toContain('PASS bottomUsed: c1 used to the bottom | c2 used to the bottom | c3 used to the bottom');
    expect(out).toContain('15/15 criteria passed');
    for (const id of ['c1', 'c2', 'c3']) expect(out).toContain(`  ${id} v1 drawn`);
    expect(out).toContain(`  c1 submitted: ${seen}`);
    expect(out).toContain('  Conversations:\n  c1: no conversation');
    expect(code).toBe(0);
    const [name] = await readdir(join(dir, 'reports'));
    const report = JSON.parse(await readFile(join(dir, 'reports', name!, 'report.json'), 'utf8'));
    expect(report).toMatchObject({ engine: 'team', scenarios: [{ id: 'R5', passed: true, criteria: expect.arrayContaining([{ kind: 'drafted', pass: true, detail: expect.any(String) }, { kind: 'polished', pass: true, detail: '3 of 3 ready draft(s) polished, 3 submitted' }]) }] });
    expect(report.scenarios[0].concepts.map((c: { conceptId: string; status: string }) => [c.conceptId, c.status])).toEqual([['c1', 'ready'], ['c2', 'ready'], ['c3', 'ready']]);
  } finally { await rm(dir, { recursive: true, force: true }); }
}, 60_000);
