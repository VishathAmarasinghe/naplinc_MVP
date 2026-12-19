/**
 * Runs one scenario in-process (batch mode, fresh projects) and prints each criterion's pass or fail, plus cost and time.
 * Usage: npx tsx scripts/run-scenario.ts S1 [--live]
 * --live calls OpenAI (costs money). Without it, VB_FAKE_MODEL=<script.json> must name a scripted fake model.
 */
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bagOfWordsEmbed, createRuntime, fakeChatFactoryFromFile, formatScenarioRun, runScenario, type Runtime, type RuntimeOptions } from '@vb/agent';
import { ScenarioSchema } from '@vb/schema';

type Measurer = Runtime['measurer'];
export type CliOptions = {
  workspace?: string; print?: (line: string) => void; env?: NodeJS.ProcessEnv;
  /** A scripted fake model (tests); VB_FAKE_MODEL does the same from the shell. */
  fakeFile?: string;
  /** Tests reuse a measurer; otherwise each runtime launches (and closes) its own. */
  measurer?: Measurer;
};

const ROOT = fileURLToPath(new URL('..', import.meta.url));

/** Returns the exit code: 0 all criteria passed, 1 some failed, 2 bad usage. */
export async function runScenarioCli(argv: string[], opts: CliOptions = {}): Promise<number> {
  const print = opts.print ?? ((l: string) => console.log(l));
  const env = opts.env ?? process.env;
  const id = argv.find((a) => !a.startsWith('--'));
  const live = argv.includes('--live');
  const fakeFile = opts.fakeFile ?? env.VB_FAKE_MODEL;
  if (!id) { print('Usage: npx tsx scripts/run-scenario.ts <S1|S6|…> [--live]'); return 2; }
  if (!live && !fakeFile) { print('Refusing to call the model: pass --live (costs money) or set VB_FAKE_MODEL to a scripted fake model.'); return 2; }
  if (live && !env.OPENAI_API_KEY) { print('--live needs OPENAI_API_KEY'); return 2; }

  const workspace = resolve(opts.workspace ?? env.VB_WORKSPACE ?? join(ROOT, 'workspace'));
  const file = join(workspace, 'scenarios', `${id}.json`);
  const raw = await readFile(file, 'utf8').catch(() => null);
  if (!raw) { print(`No scenario file ${file}`); return 2; }
  const scenario = ScenarioSchema.parse(JSON.parse(raw));

  const runtimeOptions = async (): Promise<RuntimeOptions> => ({
    workspace,
    ...(opts.measurer ? { measurer: opts.measurer } : {}),
    ...(live ? { apiKey: env.OPENAI_API_KEY } : { chatFactory: await fakeChatFactoryFromFile(fakeFile!), embedImpl: bagOfWordsEmbed }),
  });
  const close = async (rt: Runtime) => { if (!opts.measurer) await rt.measurer.close(); };

  print(`${live ? 'LIVE' : 'fake model'} · workspace ${workspace}`);
  let rt = await createRuntime(await runtimeOptions());
  try {
    const run = await runScenario(rt, scenario, {
      log: print,
      restart: async (old) => { await close(old); rt = await createRuntime(await runtimeOptions()); return rt; },
    });
    for (const line of formatScenarioRun(run)) print(line);
    return run.criteria.every((c) => c.pass) ? 0 : 1;
  } finally {
    await close(rt);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await runScenarioCli(process.argv.slice(2));
}
