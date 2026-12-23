import { PNG } from 'pngjs';
import { afterAll, expect, test } from 'vitest';
import { runDesignChecks } from '@vb/checks';
import { AGENT_MAX_POLISH_ROUNDS, type RunEvent } from '@vb/schema';
import { closeSharedMeasurer, nodeById, testEnv } from '../../test/helpers.ts';
import { RunBudget } from '../models/budget.ts';
import { measureDesign } from '../renderCtx.ts';
import { readTrace } from '../trace/trace.ts';
import { runAgent } from './runAgent.ts';

afterAll(closeSharedMeasurer);

/** A soft blue-green photo stand-in, so the sample's image a1 is not an empty placeholder (the reviewer would rightly flag it). */
function photo(): Buffer {
  const png = new PNG({ width: 800, height: 420 });
  for (let y = 0; y < png.height; y++) for (let x = 0; x < png.width; x++) {
    const i = (y * png.width + x) * 4;
    png.data[i] = 40 + Math.round((x / png.width) * 60); png.data[i + 1] = 90 + Math.round((y / png.height) * 70); png.data[i + 2] = 120; png.data[i + 3] = 255;
  }
  return PNG.sync.write(png);
}

async function live(message: string, selection: { nodeId: string } | null) {
  const env = await testEnv({ live: true, ownFiles: true });
  const png = photo();
  await env.rt.store.saveAsset(env.projectId, { original: png, preview: png, ext: 'png' }, { mime: 'image/png', width: 800, height: 420, brightness: 0.45 });
  const budget = new RunBudget(1);
  const events: RunEvent[] = [];
  const started = Date.now();
  const r = await runAgent(env.rt, {
    projectId: env.projectId, runId: 'live', message, format: 'carousel', selection, recentChat: [], lastCheckSummary: null,
    design: await env.rt.store.loadDesign(env.projectId), sink: { emit: (e) => events.push(e) }, budget,
  });
  const trace = await readTrace(env.rt.store, env.projectId, 'live');
  console.log('model calls (node ms/in/out $):', trace.map((t) => `${t.node} ${t.ms}/${t.inputTokens}/${t.outputTokens} $${t.usd}${t.error ? ' ERR ' + t.error.slice(0, 160) : ''}`).join('  '));
  return { env, r, events, ms: Date.now() - started, usd: budget.totalUsd };
}

const reviews = (events: RunEvent[]) => events.filter((e): e is Extract<RunEvent, { type: 'design_review' }> => e.type === 'design_review');

// The UI-test case: a 96px title wraps and squashes the underline. The user's size must stay; polish fixes the rest.
test('live: "make the title 96px" runs the review, keeps 96px, ends with no squashed parts on p1, at most 2 polish rounds, under $0.05', async () => {
  const { env, r, events, ms, usd } = await live('Make the title 96px so it stands out', null);
  try {
    const rounds = reviews(events);
    const tools = events.filter((e) => e.type === 'step_started').map((e) => (e as { node: string }).node);
    console.log(`designer: ${ms} ms, $${usd}, tools: ${tools.join(', ')}`);
    for (const rv of rounds) console.log(`review ${rv.round}: ${rv.passed ? 'passed' : 'not passed'} ${JSON.stringify(rv.scores)} ${rv.findings.map((f) => `${f.priority} ${f.partId}: ${f.problem}`).join(' | ')}`);
    const done = events.find((e) => e.type === 'ops_applied');
    console.log(`ops: ${JSON.stringify(done && 'result' in done ? (done.result as { applied: unknown[] }).applied : [])} polishFrom ${done && 'polishFrom' in done ? done.polishFrom : '-'}`);
    console.log(`reply: ${r.reply}`);
    expect(rounds.length).toBeGreaterThanOrEqual(1);
    expect(rounds.length).toBeLessThanOrEqual(AGENT_MAX_POLISH_ROUNDS + 1);
    const design = await env.rt.store.loadDesign(env.projectId);
    expect(nodeById(design, 'n2').style?.['font-size']).toBe('96px');
    const { m } = (await measureDesign(env.rt, env.projectId, design, ['p1'])).p1!;
    const squashed = runDesignChecks(design, 'p1', m, env.rt.brand).filter((c) => c.check === 'squashed');
    expect(squashed.map((c) => c.message)).toEqual([]);
    expect(usd).toBeLessThan(0.05);
  } finally { await env.cleanup(); }
}, 300000);

test('live: "make this bolder" still finishes within 8 s (no review when nothing moves)', async () => {
  const { env, r, events, ms, usd } = await live('make this bolder', { nodeId: 'n2' });
  try {
    console.log(`bolder: ${ms} ms, $${usd}; reply: ${r.reply}`);
    expect(reviews(events)).toEqual([]);
    expect(ms).toBeLessThan(8000);
  } finally { await env.cleanup(); }
}, 60000);
