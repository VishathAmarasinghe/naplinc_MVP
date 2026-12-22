/**
 * Runs scenarios in-process (batch mode, fresh projects) and prints each criterion's pass or fail, plus cost and time.
 * Usage: npx tsx scripts/run-scenario.ts <ids…> [--live] [--label <name>] [--max-usd <n>] [--engine classic|team] [--models <file>]
 *     [--skill <name>] [--allow-placeholder-brand]
 *   ids: S1, R10, a comma list (R1,R2), or a bare prefix (R = every R<n> scenario, in number order).
 *   --live calls OpenAI (costs money). Without it, VB_FAKE_MODEL=<script.json> must name a scripted fake model.
 *   --label writes a batch report to workspace/reports/<date>-<label>/ (report.json, report.md, renders/); a run of more
 *     than one scenario writes one too (label "batch"). Score it blind with scripts/score-sheet.ts.
 *   --max-usd starts no further scenario once the batch has spent that much (each run also has its own cost cap).
 *   --engine picks the system: classic (default) or team, the two agents of docs/two-agent-plan.md. Team runs approve
 *     the words by themselves, print the hand-over, make one design until phase 3 is built, and refuse carousels.
 *   --models runs on another models file than workspace/models.json: a path, or a file name in the workspace.
 *   --skill gives the classic system another design skill in place of its own and its Avoid list, e.g. art-direction (test D).
 *   --allow-placeholder-brand lets a live run use the template brand name ("Your brand"), which live runs refuse by default.
 */
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  bagOfWordsEmbed, createRuntime, ENGINES, failedEntry, fakeChatFactoryFromFile, formatBatchReport, formatScenarioRun, runScenario, scenarioEntry, startLangfuse, stopLangfuse,
  type BatchReport, type Engine, type Runtime, type RuntimeOptions,
} from '@vb/agent';
import { isPlaceholderBrand, ModelsConfigSchema, ScenarioSchema, type ModelsConfig, type Scenario } from '@vb/schema';

type Measurer = Runtime['measurer'];
export type CliOptions = {
  workspace?: string; print?: (line: string) => void; env?: NodeJS.ProcessEnv;
  /** A scripted fake model (tests); VB_FAKE_MODEL does the same from the shell. */
  fakeFile?: string;
  /** Tests reuse a measurer; otherwise each runtime launches (and closes) its own. */
  measurer?: Measurer;
};
export type CliArgs = { ids: string[]; live: boolean; label: string | null; maxUsd: number | null; engine: Engine; models: string | null; skill: string | null; allowPlaceholderBrand: boolean };

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const USAGE = 'Usage: npx tsx scripts/run-scenario.ts <S1|R10|R1,R2|R …> [--live] [--label <name>] [--max-usd <n>] [--engine classic|team] [--models <file>] [--skill <name>] [--allow-placeholder-brand]';

/** Ids and flags; a flag's value may follow it or come after "=". Throws on an unknown or incomplete flag. */
export function parseCliArgs(argv: string[]): CliArgs {
  const out: CliArgs = { ids: [], live: false, label: null, maxUsd: null, engine: 'classic', models: null, skill: null, allowPlaceholderBrand: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (!a.startsWith('--')) { out.ids.push(...a.split(',').map((x) => x.trim()).filter(Boolean)); continue; }
    const [flag, inline] = a.split(/=(.*)/s, 2) as [string, string | undefined];
    const value = () => {
      const v = inline ?? argv[++i];
      if (v === undefined || v.startsWith('--') || !v.trim()) throw new Error(`${flag} needs a value`);
      return v.trim();
    };
    if (flag === '--live') out.live = true;
    else if (flag === '--allow-placeholder-brand') out.allowPlaceholderBrand = true;
    else if (flag === '--label') {
      const v = value();
      if (!/^[a-z0-9][a-z0-9._-]{0,40}$/i.test(v)) throw new Error('--label may hold letters, digits, ".", "_" and "-" only');
      out.label = v;
    } else if (flag === '--max-usd') {
      const v = Number(value());
      if (!Number.isFinite(v) || v < 0) throw new Error('--max-usd needs a number of dollars');
      out.maxUsd = v;
    } else if (flag === '--engine') {
      const v = value() as Engine;
      if (!ENGINES.includes(v)) throw new Error(`--engine is ${ENGINES.join(' or ')}`);
      out.engine = v;
    } else if (flag === '--models') out.models = value();
    else if (flag === '--skill') out.skill = value();
    else throw new Error(`unknown option ${flag}`);
  }
  return out;
}

/** "R" → every R<n>.json in number order; other ids as given; each once. */
export function expandScenarioIds(ids: string[], files: string[]): string[] {
  const out: string[] = [];
  for (const id of ids) {
    if (/^[A-Z]+$/.test(id)) {
      const re = new RegExp(`^${id}(\\d+)\\.json$`);
      out.push(...files.flatMap((f) => { const m = re.exec(f); return m ? [{ id: `${id}${m[1]}`, n: Number(m[1]) }] : []; }).sort((a, b) => a.n - b.n).map((x) => x.id));
    } else out.push(id);
  }
  return [...new Set(out)];
}

/** The models file of a run: `--models` as a path or as a file name in the workspace, else the workspace's models.json. */
async function modelsFileOf(workspace: string, given: string | null): Promise<string> {
  const paths = given ? [resolve(given), resolve(workspace, given)] : [join(workspace, 'models.json')];
  for (const p of paths) if ((await stat(p).catch(() => null))?.isFile()) return p;
  throw new Error(`No models file at ${paths.join(' or ')}`);
}

/** Model per tier, recorded in the report; the image model when it is on. */
function tierModels({ tiers, image }: ModelsConfig): Record<string, string> {
  return { ...Object.fromEntries(Object.entries(tiers).map(([t, v]) => [t, v.model])), ...(image?.enabled ? { image: image.model } : {}) };
}

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
/** workspace/reports/<date>-<label>, with -2, -3 … when that folder exists already. */
async function reportDir(workspace: string, label: string): Promise<string> {
  const base = join(workspace, 'reports', `${today()}-${label}`);
  for (let n = 1; ; n++) {
    const dir = n === 1 ? base : `${base}-${n}`;
    if (!(await stat(dir).catch(() => null))) { await mkdir(dir, { recursive: true }); return dir; }
  }
}

/** Returns the exit code: 0 all criteria passed, 1 some failed, 2 bad usage. */
export async function runScenarioCli(argv: string[], opts: CliOptions = {}): Promise<number> {
  const print = opts.print ?? ((l: string) => console.log(l));
  const env = opts.env ?? process.env;
  let args: CliArgs;
  try { args = parseCliArgs(argv); } catch (e) { print(`${(e as Error).message}\n${USAGE}`); return 2; }
  const fakeFile = opts.fakeFile ?? env.VB_FAKE_MODEL;
  if (!args.ids.length) { print(USAGE); return 2; }
  if (!args.live && !fakeFile) { print('Refusing to call the model: pass --live (costs money) or set VB_FAKE_MODEL to a scripted fake model.'); return 2; }
  if (args.live && !env.OPENAI_API_KEY) { print('--live needs OPENAI_API_KEY'); return 2; }

  const workspace = resolve(opts.workspace ?? env.VB_WORKSPACE ?? join(ROOT, 'workspace'));
  if (args.live && !args.allowPlaceholderBrand) {
    // vb4 P1.7: scored and live runs never show the template brand ("Your brand"); the reviewer marks it as unfinished.
    const brand = JSON.parse(await readFile(join(workspace, 'brand.json'), 'utf8').catch(() => '{}')) as { name?: string; handle?: string };
    if (isPlaceholderBrand({ name: brand.name ?? '', handle: brand.handle ?? '' })) {
      print(`brand.json still has the template name "${brand.name}" (${brand.handle}): set the real brand name and handle before a live run, or pass --allow-placeholder-brand.`);
      return 2;
    }
  }
  let modelsFile: string;
  let models: ModelsConfig;
  try {
    modelsFile = await modelsFileOf(workspace, args.models);
    models = ModelsConfigSchema.parse(JSON.parse(await readFile(modelsFile, 'utf8')));
  } catch (e) { print(`Models: ${(e as Error).message}`); return 2; }
  const dir = join(workspace, 'scenarios');
  const ids = expandScenarioIds(args.ids, await readdir(dir).catch(() => []));
  if (!ids.length) { print(`No scenario matches ${args.ids.join(' ')} in ${dir}`); return 2; }
  const scenarios: Scenario[] = [];
  for (const id of ids) {
    const raw = await readFile(join(dir, `${id}.json`), 'utf8').catch(() => null);
    if (!raw) { print(`No scenario file ${join(dir, `${id}.json`)}`); return 2; }
    scenarios.push(ScenarioSchema.parse(JSON.parse(raw)));
  }
  const carousels = scenarios.filter((s) => s.input.format === 'carousel').map((s) => s.id);
  if (args.engine === 'team' && carousels.length) { print(`--engine team makes single posts only: leave out ${carousels.join(', ')}.`); return 2; }
  if (args.skill && args.engine === 'team') { print('--skill is for the classic engine: the team engine has its own art direction.'); return 2; }
  if (args.skill && !(await stat(join(ROOT, 'skills', args.skill, 'SKILL.md')).catch(() => null))) { print(`No skill "${args.skill}" in ${join(ROOT, 'skills')}`); return 2; }
  const label = args.label ?? (scenarios.length > 1 ? 'batch' : null);

  const runtimeOptions = async (): Promise<RuntimeOptions> => ({
    workspace, modelsFile, ...(args.skill ? { skillInstead: { 'social-post-design': args.skill } } : {}),
    ...(opts.measurer ? { measurer: opts.measurer } : {}),
    ...(args.live ? { apiKey: env.OPENAI_API_KEY } : { chatFactory: await fakeChatFactoryFromFile(fakeFile!), embedImpl: bagOfWordsEmbed }),
  });
  const close = async (rt: Runtime) => { if (!opts.measurer) await rt.measurer.close(); };

  print(`${args.live ? 'LIVE' : 'fake model'} · workspace ${workspace}${scenarios.length > 1 ? ` · ${scenarios.length} scenarios` : ''}`);
  print(`Engine ${args.engine}${args.skill ? ` with the ${args.skill} skill` : ''} · ${basename(modelsFile)}: ${Object.entries(tierModels(models)).map(([t, m]) => `${t} ${m}`).join(', ')}`);
  if (args.live) { const lf = startLangfuse(env); print(`Langfuse tracing ${lf.on ? `on (${lf.baseUrl})` : `off (${lf.reason})`}`); }
  let rt = await createRuntime(await runtimeOptions());
  const out = label ? await reportDir(workspace, label) : null;
  const report: BatchReport = {
    version: 1, label: label ?? '', createdAt: new Date().toISOString(), live: args.live,
    engine: args.engine, modelsFile: basename(modelsFile), models: tierModels(models), ...(args.skill ? { skill: args.skill } : {}),
    scenarios: [], skipped: [],
  };
  let spent = 0;
  let allPassed = true;
  try {
    for (const [i, scenario] of scenarios.entries()) {
      if (args.maxUsd !== null && spent >= args.maxUsd && i > 0) {
        report.skipped = scenarios.slice(i).map((s) => s.id);
        print(`Stopped: $${spent.toFixed(4)} spent of the $${args.maxUsd.toFixed(4)} limit; not run: ${report.skipped.join(', ')}`);
        allPassed = false;
        break;
      }
      const started = Date.now();
      try {
        const run = await runScenario(rt, scenario, {
          log: print, engine: args.engine,
          restart: async (old) => { await close(old); rt = await createRuntime(await runtimeOptions()); return rt; },
        });
        for (const line of formatScenarioRun(run)) print(line);
        spent += run.costUsd;
        if (!run.criteria.every((c) => c.pass)) allPassed = false;
        if (out) report.scenarios.push(await scenarioEntry(rt, scenario, run, out));
      } catch (e) {
        // One scenario that throws must not cost the batch the others.
        const message = e instanceof Error ? e.message : String(e);
        print(`${scenario.id} ${scenario.title}\n  ERROR ${message}`);
        allPassed = false;
        if (out) report.scenarios.push(failedEntry(scenario, message, Date.now() - started));
      }
      if (out) await writeFile(join(out, 'report.json'), JSON.stringify(report, null, 2));
    }
    if (out) {
      await writeFile(join(out, 'report.json'), JSON.stringify(report, null, 2));
      await writeFile(join(out, 'report.md'), formatBatchReport(report));
      if (scenarios.length > 1) print(`Batch: ${report.scenarios.filter((s) => s.passed).length}/${report.scenarios.length} scenarios passed · $${spent.toFixed(4)}`);
      print(`Report: ${join(out, 'report.md')}`);
    }
    return allPassed ? 0 : 1;
  } finally {
    await close(rt);
    await stopLangfuse();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await runScenarioCli(process.argv.slice(2));
}
