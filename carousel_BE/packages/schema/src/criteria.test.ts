import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';
import { AutoCriterionSchema } from './criteria.ts';
import { ScenarioSchema } from './scenario.ts';

const DIR = fileURLToPath(new URL('../../../workspace/scenarios', import.meta.url));

test('every scenario file parses, is named by its id, and has checks and a cost limit', () => {
  const files = readdirSync(DIR).filter((f) => f.endsWith('.json')).sort();
  expect(files).toEqual(Array.from({ length: 8 }, (_, i) => `C${i + 1}.json`));
  for (const f of files) {
    const s = ScenarioSchema.parse(JSON.parse(readFileSync(`${DIR}/${f}`, 'utf8')));
    expect(s.id).toBe(f.replace('.json', ''));
    expect(s.checks!.map((c) => c.kind), f).toContain('costMax');
    if (s.input.kind === 'notes') expect(s.input.text!.split(/\s+/).length, `${f} is real material`).toBeGreaterThanOrEqual(40);
  }
});

test('criteria and inputs with unknown kinds or bad fields are refused', () => {
  const ok = (c: unknown) => AutoCriterionSchema.safeParse(c).success;
  expect([ok({ kind: 'slideCount', min: 4, max: 10 }), ok({ kind: 'sourcesOf', source: 'web', min: 1 }), ok({ kind: 'conflictFlagged' })]).toEqual([true, true, true]);
  expect([ok({ kind: 'nope' }), ok({ kind: 'slideCount', min: 0, max: 3 }), ok({ kind: 'sourcesOf', source: 'blog' })]).toEqual([false, false, false]);
  const scenario = (input: object) => ScenarioSchema.safeParse({ id: 'X', title: 'x', passCriteria: [], input: { kind: 'notes', text: 'x', ...input } }).success;
  expect([scenario({ platform: 'instagram', slides: 6 }), scenario({ platform: 'Insta Gram' }), scenario({ slides: 11 }), scenario({ format: 'single' })]).toEqual([true, false, false, false]);
});
