import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';
import { AutoCriterionSchema } from './criteria.ts';
import { ScenarioSchema } from './scenario.ts';

const DIR = fileURLToPath(new URL('../../../workspace/scenarios', import.meta.url));

test('every scenario file parses with Scenario and AutoCriterion', () => {
  const files = readdirSync(DIR).filter((f) => f.endsWith('.json')).sort();
  const regression = ['S1.json', 'S20.json', 'S21.json', 'S23.json', 'S6.json', 'S8.json', 'S9.json'];
  const realistic = Array.from({ length: 12 }, (_, i) => `R${i + 1}.json`).sort();
  // The owner's published posts (design-samples/T1–T7) as notes, for the two-agent test (phase 4).
  const published = Array.from({ length: 7 }, (_, i) => `T${i + 1}.json`);
  expect(files).toEqual([...realistic, ...regression, ...published].sort());
  for (const f of files) {
    const s = ScenarioSchema.parse(JSON.parse(readFileSync(`${DIR}/${f}`, 'utf8')));
    expect(s.id).toBe(f.replace('.json', ''));
    expect(s.checks?.length, f).toBeGreaterThan(0);
  }
});

test('the published posts T1–T7: only notes, one single post each, checked for invented numbers, cost and the time of the three designs', () => {
  for (let i = 1; i <= 7; i++) {
    const s = ScenarioSchema.parse(JSON.parse(readFileSync(`${DIR}/T${i}.json`, 'utf8')));
    expect(s.input, s.id).toMatchObject({ kind: 'notes', format: 'single' });
    const kinds = s.checks!.map((c) => c.kind);
    for (const k of ['conceptCount', 'itemsPresent', 'claimCheck', 'numbersSubsetOf', 'costMax', 'timeMax']) expect(kinds, `${s.id} ${k}`).toContain(k);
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

test('the realistic set R1–R12 (PLAN P0.1): full inputs, mixed platform and format, quality criteria', () => {
  const sc = Array.from({ length: 12 }, (_, i) => ScenarioSchema.parse(JSON.parse(readFileSync(`${DIR}/R${i + 1}.json`, 'utf8'))));
  for (const s of sc) {
    expect(s.input.kind, s.id).not.toBe('link');
    expect(s.input.text!.split(/\s+/).length, `${s.id} input is real material`).toBeGreaterThanOrEqual(40);
    const kinds = s.checks!.map((c) => c.kind);
    for (const k of ['conceptCount', 'noCheckErrors', 'itemsPresent', 'claimCheck', 'costMax']) expect(kinds, `${s.id} ${k}`).toContain(k);
  }
  expect(sc.filter((s) => s.input.platform === 'instagram').map((s) => s.id)).toEqual(['R2', 'R11']);
  expect(sc.filter((s) => s.input.format === 'carousel').map((s) => [s.id, s.input.pages])).toEqual([['R10', 5], ['R11', 4]]);
  expect(sc.find((s) => s.id === 'R10')!.checks).toContainEqual({ kind: 'pageCount', n: 5 });
});

test('scenario platform, itemsPresent and claimCheck validate', () => {
  const base = { id: 'X', title: 'x', passCriteria: [], automated: true };
  expect(ScenarioSchema.safeParse({ ...base, input: { kind: 'notes', text: 'x', format: 'single', platform: 'instagram' } }).success).toBe(true);
  expect(ScenarioSchema.safeParse({ ...base, input: { kind: 'notes', text: 'x', format: 'single', platform: 'Insta Gram' } }).success).toBe(false);
  expect(AutoCriterionSchema.safeParse({ kind: 'itemsPresent' }).success).toBe(true);
  expect(AutoCriterionSchema.safeParse({ kind: 'claimCheck', maxFlagged: 0 }).success).toBe(true);
  expect(AutoCriterionSchema.safeParse({ kind: 'claimCheck', maxFlagged: -1 }).success).toBe(false);
});
