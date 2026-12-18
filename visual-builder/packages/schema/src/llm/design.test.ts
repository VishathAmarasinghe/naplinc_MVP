import { expect, test } from 'vitest';
import { findOptionalFields } from './strict.ts';
import { DesignLlmSchema } from './design.ts';

test('DesignLlm has no optional fields', () => {
  expect(findOptionalFields(DesignLlmSchema)).toEqual([]);
});
