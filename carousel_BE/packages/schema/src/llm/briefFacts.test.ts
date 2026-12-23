import { expect, test } from 'vitest';
import { findOptionalFields } from './strict.ts';
import { BriefLlmSchema } from './brief.ts';
import { FactsLlmSchema } from './facts.ts';
import { ConceptsLlmSchema } from './concepts.ts';

test('BriefLlm and FactsLlm have no optional fields', () => {
  expect(findOptionalFields(BriefLlmSchema)).toEqual([]);
  expect(findOptionalFields(FactsLlmSchema)).toEqual([]);
});

test('ConceptsLlm has no optional fields', () => {
  expect(findOptionalFields(ConceptsLlmSchema)).toEqual([]);
});

test('ConceptsLlm v4 asks for a direction per concept and no v3 layout fields', () => {
  const shape = (ConceptsLlmSchema.shape.concepts.element as unknown as { shape: Record<string, unknown> }).shape;
  expect(Object.keys(shape)).toEqual(expect.arrayContaining(['direction']));
  for (const old of ['archetype', 'structure', 'itemTreatment', 'visual']) expect(Object.keys(shape)).not.toContain(old);
});
