import { afterAll, expect, test } from 'vitest';
import { AGENT_MAX_POLISH_ROUNDS, AGENT_MAX_STEPS, AGENT_POLISH_STEPS, type RunEvent } from '@vb/schema';
import { closeSharedMeasurer, nodeById, testEnv } from '../../test/helpers.ts';
import { RunBudget } from '../models/budget.ts';
import { readTrace } from '../trace/trace.ts';
import { runAgent } from './runAgent.ts';

afterAll(closeSharedMeasurer);

async function live(message: string, selection: { nodeId: string } | null) {
  const env = await testEnv({ live: true });
  const budget = new RunBudget(1);
  const events: RunEvent[] = [];
  const started = Date.now();
  const r = await runAgent(env.rt, {
    projectId: env.projectId, runId: 'live', message, format: 'carousel', selection, recentChat: [], lastCheckSummary: null,
    design: await env.rt.store.loadDesign(env.projectId), sink: { emit: (e) => events.push(e) }, budget,
  });
  const trace = await readTrace(env.rt.store, env.projectId, 'live');
  console.log('model calls (ms, in, out):', trace.map((t) => `${t.ms}/${t.inputTokens}/${t.outputTokens}${t.error ? ' ERR ' + t.error.slice(0, 160) : ''}`).join('  '));
  return { env, r, events, ms: Date.now() - started, usd: budget.totalUsd };
}

test('live: "make this bolder" with the headline selected sets font-weight >= 700 within 8 s and under $0.02', async () => {
  const { env, r, events, ms, usd } = await live('make this bolder', { nodeId: 'n2' });
  try {
    console.log(`bolder: ${ms} ms, $${usd}, tools: ${events.filter((e) => e.type === 'step_started').map((e) => (e as { node: string }).node).join(', ')}; reply: ${r.reply}`);
    const weight = (nodeById(await env.rt.store.loadDesign(env.projectId), 'n2').style ?? {})['font-weight'];
    expect(weight === 'bold' || Number(weight) >= 700, `font-weight ${weight}`).toBe(true);
    expect(ms).toBeLessThan(8000);
    expect(usd).toBeLessThan(0.02);
  } finally { await env.cleanup(); }
}, 60000);

test('live: "make the title stand out more" finishes within 8 tool calls (plus polish rounds) and commits a change', async () => {
  const { env, r, events, ms, usd } = await live('make the title stand out more', null);
  try {
    const tools = events.filter((e) => e.type === 'step_started' && e.node !== 'design_review').map((e) => (e as { node: string }).node);
    console.log(`stand out: ${ms} ms, $${usd}, tools: ${tools.join(', ')}; reply: ${r.reply}`);
    expect(tools.length).toBeLessThanOrEqual(AGENT_MAX_STEPS + AGENT_MAX_POLISH_ROUNDS * AGENT_POLISH_STEPS);
    expect(r.result?.applied.length ?? 0).toBeGreaterThan(0);
  } finally { await env.cleanup(); }
}, 240000);
