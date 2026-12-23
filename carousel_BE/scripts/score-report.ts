/**
 * Joins a blind score sheet's scores with the batch reports it was built from (vb4 PLAN P0.2) and prints, per label:
 * average quality, share postable, inputs with a postable concept, families per run, time and cost percentiles.
 * Usage: npx tsx scripts/score-report.ts <sheetDir> [--scores <scores.json>]
 * Writes score-report.md and score-report.json into the sheet folder.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatScoreReport, SAMPLES_LABEL, ScoreKeySchema, ScoresFileSchema, scoreSummary, type BatchReport } from '@vb/agent';

const USAGE = 'Usage: npx tsx scripts/score-report.ts <sheetDir> [--scores <scores.json>]';

/** Returns the exit code: 0 written, 2 bad usage or files that do not belong together. */
export async function scoreReportCli(argv: string[], opts: { print?: (line: string) => void } = {}): Promise<number> {
  const print = opts.print ?? ((l: string) => console.log(l));
  let dir: string | null = null;
  let scoresPath: string | null = null;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === '--scores') { const v = argv[++i]; if (!v) { print(USAGE); return 2; } scoresPath = resolve(v); }
    else if (a.startsWith('--')) { print(`unknown option ${a}\n${USAGE}`); return 2; } else dir = resolve(a);
  }
  if (!dir) { print(USAGE); return 2; }
  const json = async (p: string) => { const raw = await readFile(p, 'utf8').catch(() => null); return raw ? JSON.parse(raw) : null; };
  const key = ScoreKeySchema.safeParse(await json(join(dir, 'key.json')));
  if (!key.success) { print(`No valid key.json in ${dir}: build the sheet with scripts/score-sheet.ts first.`); return 2; }
  const scoresFile = scoresPath ?? join(dir, 'scores.json');
  const scores = ScoresFileSchema.safeParse(await json(scoresFile));
  if (!scores.success) { print(`No valid scores file at ${scoresFile}: download it from the sheet (Download scores.json).`); return 2; }
  if (scores.data.sheetId !== key.data.sheetId) { print(`${scoresFile} belongs to sheet ${scores.data.sheetId}, not to this sheet (${key.data.sheetId}).`); return 2; }
  const reports: Record<string, BatchReport> = {};
  for (const r of key.data.reports) {
    const report = await json(join(r.dir, 'report.json')) as BatchReport | null;
    if (report?.version === 1) reports[r.label] = report;
    else if (r.label !== SAMPLES_LABEL) print(`Note: no report.json in ${r.dir}; ${r.label} has no times or costs.`);
  }
  const rows = scoreSummary(key.data, scores.data, reports);
  const md = formatScoreReport(rows);
  await writeFile(join(dir, 'score-report.md'), md);
  await writeFile(join(dir, 'score-report.json'), JSON.stringify(rows, null, 2));
  for (const line of md.split('\n')) print(line);
  print(`Written: ${join(dir, 'score-report.md')}`);
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await scoreReportCli(process.argv.slice(2));
}
