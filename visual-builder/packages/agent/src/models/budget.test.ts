import { expect, test } from 'vitest';
import { RunBudget } from './budget.ts';

const paid = (node: string, usd: number) => ({ node, model: 'm', inputTokens: 1, outputTokens: 1, usd, ms: 1 });

test('a scope keeps its own calls, and its cost and its cap are the whole run\'s', () => {
  const run = new RunBudget(0.05);
  const [a, b] = [run.scope(), run.scope()];
  const inner = a.scope();
  a.add(paid('design', 0.01));
  inner.add(paid('fix', 0.02));
  b.add(paid('design', 0.03));
  expect(a.entries.map((e) => e.node)).toEqual(['design', 'fix']);
  expect([a.spentUsd, inner.spentUsd, b.spentUsd]).toEqual([0.03, 0.02, 0.03]);
  expect(run.entries).toHaveLength(3);
  expect([run.totalUsd, a.totalUsd, inner.totalUsd]).toEqual([0.06, 0.06, 0.06]);
  expect([run.exceeded, a.exceeded, b.exceeded, inner.exceeded]).toEqual([true, true, true, true]);
  expect(inner.run).toBe(run);
});
