import { afterAll, expect, test } from 'vitest';
import { MAX_HTML_BYTES } from '@vb/schema';
import { closeSharedMeasurer, testEnv } from '../../test/helpers.ts';
import { baseState, branchOf } from '../../test/graphState.ts';
import { RunBudget } from '../models/budget.ts';
import { briefNode } from './brief.ts';
import { conceptsNode } from './concepts.ts';
import { designNode } from './design.ts';
import { factsNode } from './facts.ts';

afterAll(closeSharedMeasurer);

test('live: S1 input produces 3 drafts each under 60 KB with data-name on the root', async () => {
  const env = await testEnv({ live: true });
  try {
    const budget = new RunBudget(1);
    const started = Date.now();
    let s = baseState(env.projectId, { runId: 'live' });
    s = { ...s, ...(await briefNode(env.rt, s, { budget })) };
    s = { ...s, answer: s.brief!.missing ? null : s.answer };
    s = { ...s, ...(await factsNode(env.rt, s, { budget })) };
    s = { ...s, ...(await conceptsNode(env.rt, s, { budget })) };
    const drafts = await Promise.all(s.concepts.map((c) => designNode(env.rt, s, branchOf(c), { budget })));
    console.log('concepts:', s.concepts.map((c) => `${c.strategy}: ${c.idea}`), 'usd:', budget.totalUsd, 'ms:', Date.now() - started);
    expect(drafts).toHaveLength(3);
    for (const { draft } of drafts) {
      const page = draft.pages[0]!;
      if (page.html) {
        expect(Buffer.byteLength(page.html)).toBeLessThan(MAX_HTML_BYTES);
        expect(page.html.trim()).toMatch(/^<div[^>]*data-name="Page"/);
      } else expect(page.block).toBeTruthy();
    }
  } finally { await env.cleanup(); }
}, 600_000);
