import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import type { BenchInput, BenchOutput } from '../bench/commands.ts';

export { NEW, type BenchInput, type BenchOutput, type BenchStep, type HandCommand } from '../bench/commands.ts';
export { newPageId } from '../ids.ts';
export { myLookOps, SIGN_ICONS } from '../brand.ts';

let script: Promise<string> | null = null;
/** The hand tools as one script for a browser, built once. */
function bench(): Promise<string> {
  script ??= build({ entryPoints: [fileURLToPath(new URL('../bench/browser.ts', import.meta.url))], bundle: true, write: false, format: 'iife', platform: 'browser', target: 'chrome120', logLevel: 'silent' })
    .then((r) => r.outputFiles[0]!.text)
    .catch((e: unknown) => { script = null; throw e; });
  return script;
}

/** Whoever has a browser with the files of the carousels in it (the measurer). */
export type Browser = { run(script: string, call: string, input: unknown): Promise<unknown> };

/** What the commands do to a carousel. It is not changed: the operations say what changes. */
export async function runHands(browser: Browser, input: BenchInput): Promise<BenchOutput> {
  return (await browser.run(await bench(), 'benchRun', input)) as BenchOutput;
}
