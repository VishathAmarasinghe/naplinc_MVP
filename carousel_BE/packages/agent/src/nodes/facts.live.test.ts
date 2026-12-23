import { readFileSync } from 'node:fs';
import { afterAll, expect, test } from 'vitest';
import { closeSharedMeasurer, testEnv } from '../../test/helpers.ts';
import { baseState } from '../../test/graphState.ts';
import { RunBudget } from '../models/budget.ts';
import { fetchSource } from '../sources/fetchSource.ts';
import { normaliseText } from './verifyFacts.ts';
import { briefNode } from './brief.ts';
import { factsNode } from './facts.ts';

afterAll(closeSharedMeasurer);

const article = readFileSync(new URL('../../fixtures/article.html', import.meta.url), 'utf8');

test('live: brief then facts on the article fixture; every fact quotes its paragraph and keeps its numbers', async () => {
  const env = await testEnv({ live: true });
  try {
    const source = await fetchSource('https://news.example.com/reuse', { fetchImpl: (async () => new Response(article, { headers: { 'content-type': 'text/html' } })) as typeof fetch });
    const budget = new RunBudget(1);
    let s = baseState(env.projectId, { runId: 'live', input: { kind: 'link', url: 'https://news.example.com/reuse', format: 'single' }, sources: [source] });
    s = { ...s, ...(await briefNode(env.rt, s, { budget })) };
    expect(s.brief!.coreMessage.length).toBeLessThanOrEqual(140);
    expect(s.brief!.missing).toBeUndefined();   // the article has numbers
    s = { ...s, ...(await factsNode(env.rt, s, { budget })) };
    console.log('facts:', s.facts.map((f) => f.claim), 'dropped:', s.dropped, 'usd:', budget.totalUsd);
    expect(s.facts.length).toBeGreaterThanOrEqual(3);
    for (const f of s.facts) {
      const para = s.sources.find((x) => x.id === f.sourceId)!.paragraphs.find((p) => p.id === f.paragraphId)!;
      expect(normaliseText(para.text)).toContain(f.quote);
    }
    expect(s.facts.some((f) => f.numbers.some((n) => n.raw === '62%'))).toBe(true);
    expect(budget.totalUsd).toBeLessThan(0.2);
  } finally { await env.cleanup(); }
}, 180_000);
