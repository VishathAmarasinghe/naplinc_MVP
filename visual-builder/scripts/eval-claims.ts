/**
 * Scores the claim check's model verdicts against packages/agent/fixtures/claim-cases.json: a 'pass' text must come back
 * framing or supported, a 'flag' text overstated or unsupported. Run it after changing prompts/claim_check.md.
 * Usage: npx tsx --env-file=.env scripts/eval-claims.ts --live (costs money: about 1 cent)
 */
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRuntime, judgeTexts, startLangfuse, stopLangfuse, type Runtime } from '@vb/agent';
import { newDesign, type Fact } from '@vb/schema';
import { z } from 'zod';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const ClaimCasesSchema = z.object({
  note: z.string(),
  cases: z.array(z.object({
    name: z.string(), facts: z.array(z.string()).min(1),
    texts: z.array(z.object({ role: z.string(), factIds: z.array(z.string()), text: z.string(), expect: z.enum(['pass', 'flag']) }).strict()).min(1),
  }).strict()).min(1),
}).strict();
export type ClaimCases = z.infer<typeof ClaimCasesSchema>;

export const loadClaimCases = async (): Promise<ClaimCases> =>
  ClaimCasesSchema.parse(JSON.parse(await readFile(join(ROOT, 'packages/agent/fixtures/claim-cases.json'), 'utf8')));

export type ClaimScore = { pass: { right: number; of: number }; flag: { right: number; of: number }; wrong: string[]; usd: number };

/** One model call per case. A text with no verdict counts as flagged, as it does in the app. */
export async function scoreClaims(rt: Runtime, projectId: string, { cases }: ClaimCases): Promise<ClaimScore> {
  const score: ClaimScore = { pass: { right: 0, of: 0 }, flag: { right: 0, of: 0 }, wrong: [], usd: 0 };
  for (const [i, c] of cases.entries()) {
    const texts = c.texts.map((t, n) => ({ partId: `n${n + 2}`, pageId: 'p1', name: t.role, role: t.role, text: t.text, factIds: t.factIds, block: false }));
    const approved = c.facts.map((f, n) => ({ id: `f${n + 1}`, claim: f, quote: f, sourceId: 's1', numbers: [], approved: true })) as unknown as Fact[];
    const { data, costs } = await judgeTexts(rt, { projectId, runId: `eval-claims-${i + 1}` }, { texts, ask: texts, approved, items: [], mustInclude: [], sources: [] });
    score.usd += costs.reduce((n, x) => n + x.usd, 0);
    c.texts.forEach((t, n) => {
      const v = data.texts.find((x) => x.partId === texts[n]!.partId);
      const got = v && (v.verdict === 'framing' || v.verdict === 'supported') ? 'pass' : 'flag';
      score[t.expect].of += 1;
      if (got === t.expect) score[t.expect].right += 1;
      else score.wrong.push(`${c.name}: "${t.text}" should ${t.expect === 'pass' ? 'pass' : 'be flagged'}, got ${v?.verdict ?? 'no verdict'} (${v?.reason ?? ''})`);
    });
  }
  return score;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!process.argv.includes('--live') || !process.env.OPENAI_API_KEY) {
    console.log('Refusing to call the model: pass --live (costs about 1 cent) with OPENAI_API_KEY set.');
    process.exit(2);
  }
  startLangfuse();
  const rt = await createRuntime({ workspace: join(ROOT, 'workspace'), apiKey: process.env.OPENAI_API_KEY });
  try {
    const project = await rt.store.createProject({ name: 'Claim check eval', design: newDesign(rt.brand, 'single') });
    const s = await scoreClaims(rt, project.id, await loadClaimCases());
    for (const w of s.wrong) console.log(`WRONG ${w}`);
    console.log(`Fine texts let through: ${s.pass.right}/${s.pass.of} · real claims caught: ${s.flag.right}/${s.flag.of} · $${s.usd.toFixed(4)}`);
  } finally { await rt.measurer.close(); await stopLangfuse(); }
}
