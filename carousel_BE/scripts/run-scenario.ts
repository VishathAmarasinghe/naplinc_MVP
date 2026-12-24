/**
 * Runs scenarios in-process on new projects, from the input to the saved carousel, and prints the storyline with each
 * criterion's pass or fail, the cost and the time.
 * Usage: npm run scenarios -- <ids…> [--live] [--label <name>] [--max-usd <n>] [--models <file>] [--storyline] [--allow-placeholder-brand]
 *        npm run storyline -- "<your idea>" --live
 *   ids: C1, a comma list (C1,C2), or a bare prefix (C = every C<n> scenario, in number order).
 *   --idea "<text>" runs your own idea or notes instead of a scenario.
 *   --storyline ends each run with the approved storyline: nothing is drawn (`npm run storyline` sets it).
 *   --live calls OpenAI (costs money). Without it, VB_FAKE_MODEL=<script.json> must name a scripted fake model.
 *   --label writes a report to workspace/reports/<date>-<label>/ (report.json, report.md, one storyline and one picture of all slides per scenario); a
 *     run of more than one scenario writes one too (label "batch").
 *   --max-usd starts no further scenario once the batch has spent that much (each run also has its own cost cap).
 *   --models runs on another models file than workspace/models.json: a path, or a file name in the workspace.
 *   --allow-placeholder-brand lets a live run use the template brand name ("Your brand"), which live runs refuse by default.
 */
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  bagOfWordsEmbed, createRuntime, failedEntry, fakeChatFactoryFromFile, formatBatchReport, formatScenarioRun, runScenario, scenarioEntry, startLangfuse, stopLangfuse, toRunInput,
  type BatchReport, type Runtime, type RuntimeOptions,
} from '@vb/agent';
import { pixelDiff } from '@vb/measure/node';
import { indexSettings, loadDotEnv, startTemplateIndex } from '@vb/templates';
import { isPlaceholderBrand, ModelsConfigSchema, ScenarioSchema, type ModelsConfig, type Scenario } from '@vb/schema';

type Measurer = Runtime['measurer'];
export type CliOptions = {
  workspace?: string; print?: (line: string) => void; env?: NodeJS.ProcessEnv;
  /** A scripted fake model (tests); VB_FAKE_MODEL does the same from the shell. */
  fakeFile?: string;
  /** Tests reuse a measurer; otherwise each runtime launches (and closes) its own. */
  measurer?: Measurer;
};
export type CliArgs = { ids: string[]; live: boolean; label: string | null; maxUsd: number | null; idea: string | null; models: string | null; storyline: boolean; allowPlaceholderBrand: boolean };

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const USAGE = 'Usage: npx tsx scripts/run-scenario.ts <C1|C1,C2|C …|--idea "<text>"> [--live] [--label <name>] [--max-usd <n>] [--models <file>] [--storyline] [--allow-placeholder-brand]';

/** Ids and flags; a flag's value may follow it or come after "=". Throws on an unknown or incomplete flag. */
export function parseCliArgs(argv: string[]): CliArgs {
  const out: CliArgs = { ids: [], live: false, label: null, maxUsd: null, idea: null, models: null, storyline: false, allowPlaceholderBrand: false };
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
    else if (flag === '--storyline') out.storyline = true;
    else if (flag === '--allow-placeholder-brand') out.allowPlaceholderBrand = true;
    else if (flag === '--label') {
      const v = value();
      if (!/^[a-z0-9][a-z0-9._-]{0,40}$/i.test(v)) throw new Error('--label may hold letters, digits, ".", "_" and "-" only');
      out.label = v;
    } else if (flag === '--max-usd') {
      const v = Number(value());
      if (!Number.isFinite(v) || v < 0) throw new Error('--max-usd needs a number of dollars');
      out.maxUsd = v;
    } else if (flag === '--idea') out.idea = value();
    else if (flag === '--models') out.models = value();
    else throw new Error(`unknown option ${flag}`);
  }
  return out;
}

/** "C" → every C<n>.json in number order; other ids as given; each once. */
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

/** The person's own idea or notes as a scenario without checks. */
const ownIdea = (text: string): Scenario => {
  const { kind, text: words, url } = toRunInput(text);
  return { id: 'idea', title: 'Your own idea', input: { kind, ...(words ? { text: words } : {}), ...(url ? { url } : {}) }, passCriteria: [] };
};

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
  if (!args.ids.length === !args.idea) { print(USAGE); return 2; }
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
  if (!ids.length && !args.idea) { print(`No scenario matches ${args.ids.join(' ')} in ${dir}`); return 2; }
  const scenarios: Scenario[] = args.idea ? [ownIdea(args.idea)] : [];
  for (const id of ids) {
    const raw = await readFile(join(dir, `${id}.json`), 'utf8').catch(() => null);
    if (!raw) { print(`No scenario file ${join(dir, `${id}.json`)}`); return 2; }
    scenarios.push(ScenarioSchema.parse(JSON.parse(raw)));
  }
  const label = args.label ?? (scenarios.length > 1 ? 'batch' : null);

  const runtimeOptions = async (): Promise<RuntimeOptions> => ({
    workspace, modelsFile, storylineOnly: args.storyline,
    ...(opts.measurer ? { measurer: opts.measurer } : {}),
    ...(args.live ? { apiKey: env.OPENAI_API_KEY } : { chatFactory: await fakeChatFactoryFromFile(fakeFile!), embedImpl: bagOfWordsEmbed }),
  });
  const close = async (rt: Runtime) => { if (!opts.measurer) await rt.measurer.close(); };

  print(`${args.live ? 'LIVE' : 'fake model'}${args.storyline ? ' · storyline only' : ''} · workspace ${workspace}${scenarios.length > 1 ? ` · ${scenarios.length} scenarios` : ''}`);
  print(`${basename(modelsFile)}: ${Object.entries(tierModels(models)).map(([t, m]) => `${t} ${m}`).join(', ')}`);
  if (args.live) { const lf = startLangfuse(env); print(`Langfuse tracing ${lf.on ? `on (${lf.baseUrl})` : `off (${lf.reason})`}`); }
  const rt = await createRuntime(await runtimeOptions());
  // Live runs that draw work with the templates, like the server; nothing is watched, a run is over soon.
  const templates = args.live && !args.storyline ? startTemplateIndex({ ...indexSettings(ROOT), watch: false }, { brand: rt.brand, measurer: rt.measurer, diff: pixelDiff }) : null;
  if (templates) rt.templates = templates.library;
  const out = label ? await reportDir(workspace, label) : null;
  const report: BatchReport = {
    version: 2, label: label ?? '', createdAt: new Date().toISOString(), live: args.live,
    modelsFile: basename(modelsFile), models: tierModels(models),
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
        const run = await runScenario(rt, scenario, { log: print });
        for (const line of formatScenarioRun(run)) print(line);
        spent += run.costUsd;
        if (!run.criteria.every((c) => c.pass)) allPassed = false;
        if (out) report.scenarios.push(await scenarioEntry(scenario, run, out, rt.store));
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
    templates?.close();
    await close(rt);
    await stopLangfuse();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  // The same settings and key as the server's (.env, OPENAI_ENV_FILE).
  loadDotEnv(ROOT);
  process.exitCode = await runScenarioCli(process.argv.slice(2));
}
