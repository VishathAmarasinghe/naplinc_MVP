import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';
import { AutoCriterionSchema } from './criteria.ts';
import { ScenarioSchema } from './scenario.ts';

const DIR = fileURLToPath(new URL('../../../workspace/scenarios', import.meta.url));

test('every scenario file parses with Scenario and AutoCriterion', () => {
  const files = readdirSync(DIR).filter((f) => f.endsWith('.json')).sort();
  expect(files).toEqual(['S1.json', 'S20.json', 'S21.json', 'S23.json', 'S6.json', 'S8.json', 'S9.json']);
  for (const f of files) {
    const s = ScenarioSchema.parse(JSON.parse(readFileSync(`${DIR}/${f}`, 'utf8')));
    expect(s.id).toBe(f.replace('.json', ''));
    expect(s.checks?.length, f).toBeGreaterThan(0);
  }
});

test('AutoCriterion rejects unknown kinds and bad fields', () => {
  expect(AutoCriterionSchema.safeParse({ kind: 'conceptCount', min: 3 }).success).toBe(true);
  expect(AutoCriterionSchema.safeParse({ kind: 'blockUsed', block: 'bigStat' }).success).toBe(true);
  expect(AutoCriterionSchema.safeParse({ kind: 'blockUsed', block: 'pie' }).success).toBe(false);
  expect(AutoCriterionSchema.safeParse({ kind: 'timeMax', ms: 1000, of: 'firstConcept' }).success).toBe(true);
  expect(AutoCriterionSchema.safeParse({ kind: 'nope' }).success).toBe(false);
  expect(ScenarioSchema.safeParse({ id: 'X', title: 'x', input: { kind: 'idea', text: 'x', format: 'single' }, passCriteria: [], automated: true, checks: [{ kind: 'nope' }] }).success).toBe(false);
});
