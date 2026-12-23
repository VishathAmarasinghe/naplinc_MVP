import { expect, test } from 'vitest';
import { findOptionalFields } from './strict.ts';
import { LibraryDescribeLlmSchema } from './libraryDescribe.ts';

test('LibraryDescribeLlm has no optional fields', () => {
  expect(findOptionalFields(LibraryDescribeLlmSchema)).toEqual([]);
  expect(LibraryDescribeLlmSchema.parse({
    category: 'stat', archetype: 'big-number', goodFor: ['data'], style: ['bold'], ideas: ['big number'], whyItWorks: ['number about 4× the label'],
    layout: { zones: [{ role: 'number', area: [0, 0.2, 1, 0.4] }], density: 'low', colourRoles: ['dark base'] },
  }).category).toBe('stat');
});
