import { expect, test } from 'vitest';
import { FakeToolTurn } from './fake.ts';
import { fakeResponsesFromJson } from './fakeFile.ts';

test('fake model file: { toolCalls, text } entries become FakeToolTurns and strings stay final replies', () => {
  const r = fakeResponsesFromJson([{ toolCalls: [{ name: 'read_design', args: {} }], text: 'Looking' }, 'Done.']);
  expect(r[0]).toBeInstanceOf(FakeToolTurn);
  expect((r[0] as FakeToolTurn).calls).toEqual([{ name: 'read_design', args: {} }]);
  expect((r[0] as FakeToolTurn).text).toBe('Looking');
  expect(r[1]).toBe('Done.');
  expect(() => fakeResponsesFromJson({})).toThrow(/a JSON list/);
  expect(() => fakeResponsesFromJson([{ text: 'x' }])).toThrow(/entry 0/);
});
