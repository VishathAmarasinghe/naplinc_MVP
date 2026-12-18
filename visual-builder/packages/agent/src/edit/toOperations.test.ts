import { expect, test } from 'vitest';
import { ApplyEditArgsSchema, findOptionalFields, LlmOpSchema } from '@vb/schema';
import { toOperations } from './toOperations.ts';

test('toOperations parses valueJson and reports bad JSON as invalid', () => {
  const { ops, invalid } = toOperations([
    { op: 'set', id: 'n2', path: 'style.font-size', valueJson: '"96px"' },
    { op: 'set', id: 'n2', path: 'style.color', valueJson: '{bad' },
    { op: 'setRuns', id: 'n9', runs: [{ text: 'Hi', mark: null, bold: true, italic: null }] },
    { op: 'blockItem', id: 'n3', path: 'items', action: 'remove', itemId: 'i20', itemJson: null, afterId: null },
  ]);
  expect(ops).toEqual([
    { op: 'set', id: 'n2', path: 'style.font-size', value: '96px' },
    { op: 'setRuns', id: 'n9', runs: [{ text: 'Hi', bold: true }] },
    { op: 'blockItem', id: 'n3', path: 'items', action: 'remove', itemId: 'i20' },
  ]);
  expect(invalid).toHaveLength(1);
  expect(invalid[0]!.reason).toMatch(/valueJson/);
});

test('LlmOp and ApplyEditArgs have no optional fields', () => {
  expect(findOptionalFields(LlmOpSchema)).toEqual([]);
  expect(findOptionalFields(ApplyEditArgsSchema)).toEqual([]);
});
