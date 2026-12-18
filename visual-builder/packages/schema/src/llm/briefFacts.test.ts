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
