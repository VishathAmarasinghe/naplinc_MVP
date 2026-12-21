/**
 * Builds a blind score sheet (vb4 PLAN P0.2) from one or more scenario batch reports.
 * Usage: npx tsx scripts/score-sheet.ts <reportDir> [<reportDir> …] [--out <dir>] [--seed <n>]
 *   One report: the sheet goes into its folder. Several (to compare labels blind, mixed in one sheet): --out, or
 *   workspace/reports/<date>-sheet-<label>-vs-<label>/.
 * Writes sheet.html (open it in a browser), sheet-renders/ and key.json (the answer key: do not open while scoring).
 * The page downloads scores.json; put it beside sheet.html and run scripts/score-report.ts on the folder.
 */
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSheet, sheetHtml, type BatchReport } from '@vb/agent';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const USAGE = 'Usage: npx tsx scripts/score-sheet.ts <reportDir> [<reportDir> …] [--out <dir>] [--seed <n>]';
export type SheetCliOptions = { print?: (line: string) => void; workspace?: string; now?: () => Date };

const today = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Returns the exit code: 0 written, 2 bad usage or an unreadable report. */
export async function scoreSheetCli(argv: string[], opts: SheetCliOptions = {}): Promise<number> {
  const print = opts.print ?? ((l: string) => console.log(l));
  const now = opts.now?.() ?? new Date();
  const dirs: string[] = [];
  let out: string | null = null;
  let seed: number | null = null;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === '--out' || a === '--seed') {
      const v = argv[++i];
      if (!v) { print(`${a} needs a value\n${USAGE}`); return 2; }
      if (a === '--out') out = resolve(v);
      else if (!/^\d+$/.test(v)) { print(`--seed needs a whole number\n${USAGE}`); return 2; } else seed = Number(v);
    } else if (a.startsWith('--')) { print(`unknown option ${a}\n${USAGE}`); return 2; } else dirs.push(resolve(a));
  }
  if (!dirs.length) { print(USAGE); return 2; }
  const reports: { dir: string; report: BatchReport }[] = [];
  for (const dir of dirs) {
    const raw = await readFile(join(dir, 'report.json'), 'utf8').catch(() => null);
    const report = raw ? (JSON.parse(raw) as BatchReport) : null;
    if (!report || report.version !== 1) { print(`No batch report (report.json, version 1) in ${dir}`); return 2; }
    reports.push({ dir, report });
  }
  const workspace = resolve(opts.workspace ?? join(ROOT, 'workspace'));
  const target = out ?? (reports.length === 1 ? dirs[0]! : join(workspace, 'reports', `${today(now)}-sheet-${reports.map((r) => r.report.label || 'batch').join('-vs-')}`));
  const sheet = buildSheet(reports, { seed: seed ?? Math.floor(Math.random() * 2 ** 31), createdAt: now.toISOString() });
  if (!sheet.items.length) { print('The reports hold no concept with a render: nothing to score.'); return 2; }
  await mkdir(join(target, 'sheet-renders'), { recursive: true });
  for (const c of sheet.copies) {
    await mkdir(dirname(join(target, c.to)), { recursive: true });
    await copyFile(c.from, join(target, c.to));
  }
  await writeFile(join(target, 'sheet.html'), sheetHtml(sheet));
  await writeFile(join(target, 'key.json'), JSON.stringify(sheet.key, null, 2));
  print(`Sheet: ${join(target, 'sheet.html')} (${sheet.items.length} concepts, seed ${sheet.key.seed})`);
  print('Score it in a browser, download scores.json into that folder, then: npx tsx scripts/score-report.ts ' + JSON.stringify(target));
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await scoreSheetCli(process.argv.slice(2));
}
