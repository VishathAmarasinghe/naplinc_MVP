/**
 * Builds a blind score sheet (vb4 PLAN P0.2) from one or more scenario batch reports.
 * Usage: npx tsx scripts/score-sheet.ts <reportDir> [<reportDir> …] [--out <dir>] [--seed <n>]
 *        npx tsx scripts/score-sheet.ts --samples <picture or folder> […] [--out <dir>] [--seed <n>]
 *   --samples: a calibration sheet of plain pictures (PNG, JPEG, WebP, GIF), such as the owner's chosen posts; a folder
 *   gives all its pictures. Default folder: workspace/reports/<date>-sheet-samples/.
 *   One report: the sheet goes into its folder. Several (to compare labels blind, mixed in one sheet): --out, or
 *   workspace/reports/<date>-sheet-<label>-vs-<label>/.
 * Writes sheet.html (open it in a browser), sheet-renders/ and key.json (the answer key: do not open while scoring).
 * The page downloads scores.json; put it beside sheet.html and run scripts/score-report.ts on the folder.
 */
import { copyFile, mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSampleSheet, buildSheet, SAMPLE_EXTENSIONS, sheetHtml, type BatchReport, type Sheet } from '@vb/agent';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const USAGE = 'Usage: npx tsx scripts/score-sheet.ts <reportDir> [<reportDir> …] [--out <dir>] [--seed <n>]\n       npx tsx scripts/score-sheet.ts --samples <picture or folder> […] [--out <dir>] [--seed <n>]';
const isPicture = (f: string) => (SAMPLE_EXTENSIONS as readonly string[]).includes(extname(f).toLowerCase());
export type SheetCliOptions = { print?: (line: string) => void; workspace?: string; now?: () => Date };

const today = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Returns the exit code: 0 written, 2 bad usage or an unreadable report. */
export async function scoreSheetCli(argv: string[], opts: SheetCliOptions = {}): Promise<number> {
  const print = opts.print ?? ((l: string) => console.log(l));
  const now = opts.now?.() ?? new Date();
  const dirs: string[] = [];
  let out: string | null = null;
  let seed: number | null = null;
  let samples = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === '--samples') samples = true;
    else if (a === '--out' || a === '--seed') {
      const v = argv[++i];
      if (!v) { print(`${a} needs a value\n${USAGE}`); return 2; }
      if (a === '--out') out = resolve(v);
      else if (!/^\d+$/.test(v)) { print(`--seed needs a whole number\n${USAGE}`); return 2; } else seed = Number(v);
    } else if (a.startsWith('--')) { print(`unknown option ${a}\n${USAGE}`); return 2; } else dirs.push(resolve(a));
  }
  if (!dirs.length) { print(USAGE); return 2; }
  const workspace = resolve(opts.workspace ?? join(ROOT, 'workspace'));
  const write = async (target: string, sheet: Sheet, what: string) => {
    await mkdir(join(target, 'sheet-renders'), { recursive: true });
    for (const c of sheet.copies) {
      await mkdir(dirname(join(target, c.to)), { recursive: true });
      await copyFile(c.from, join(target, c.to));
    }
    await writeFile(join(target, 'sheet.html'), sheetHtml(sheet));
    await writeFile(join(target, 'key.json'), JSON.stringify(sheet.key, null, 2));
    print(`Sheet: ${join(target, 'sheet.html')} (${sheet.items.length} ${what}, seed ${sheet.key.seed})`);
    print('Score it in a browser, download scores.json into that folder, then: npx tsx scripts/score-report.ts ' + JSON.stringify(target));
  };

  if (samples) {
    const files: string[] = [];
    for (const p of dirs) {
      const st = await stat(p).catch(() => null);
      if (!st) { print(`No such picture or folder: ${p}`); return 2; }
      if (st.isDirectory()) files.push(...(await readdir(p)).filter(isPicture).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).map((f) => join(p, f)));
      else if (isPicture(p)) files.push(p);
      else { print(`Not a picture (${SAMPLE_EXTENSIONS.join(', ')}): ${p}`); return 2; }
    }
    const names = files.map((f) => f.split(/[\\/]/).at(-1)!.replace(/\.[^.]+$/, ''));
    const twice = names.find((n, i) => names.indexOf(n) !== i);
    if (twice) { print(`Two samples are named ${twice}: each sample needs its own name.`); return 2; }
    if (!files.length) { print('No pictures to score.'); return 2; }
    const target = out ?? join(workspace, 'reports', `${today(now)}-sheet-samples`);
    await write(target, buildSampleSheet(files, { seed: seed ?? Math.floor(Math.random() * 2 ** 31), createdAt: now.toISOString(), dir: target }), 'samples');
    return 0;
  }

  const reports: { dir: string; report: BatchReport }[] = [];
  for (const dir of dirs) {
    const raw = await readFile(join(dir, 'report.json'), 'utf8').catch(() => null);
    const report = raw ? (JSON.parse(raw) as BatchReport) : null;
    if (!report || report.version !== 1) { print(`No batch report (report.json, version 1) in ${dir}`); return 2; }
    reports.push({ dir, report });
  }
  const target = out ?? (reports.length === 1 ? dirs[0]! : join(workspace, 'reports', `${today(now)}-sheet-${reports.map((r) => r.report.label || 'batch').join('-vs-')}`));
  const sheet = buildSheet(reports, { seed: seed ?? Math.floor(Math.random() * 2 ** 31), createdAt: now.toISOString() });
  if (!sheet.items.length) { print('The reports hold no concept with a render: nothing to score.'); return 2; }
  await write(target, sheet, 'concepts');
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await scoreSheetCli(process.argv.slice(2));
}
