import { expect, test } from 'vitest';
import { CheckLayoutArgsSchema, findOptionalFields, ReadDesignArgsSchema, ReadPartArgsSchema, ScreenshotArgsSchema, UndoLastVersionArgsSchema } from '@vb/schema';
import { agentTools, toolSpecs } from './registry.ts';

test('every tool argument schema has no optional fields', () => {
  for (const s of [ReadDesignArgsSchema, ReadPartArgsSchema, CheckLayoutArgsSchema, ScreenshotArgsSchema, UndoLastVersionArgsSchema]) expect(findOptionalFields(s)).toEqual([]);
});

test('agentTools() returns the six tools in registration order and toolSpecs keeps names and descriptions', () => {
  const tools = agentTools();
  expect(tools.map((t) => t.name)).toEqual(['read_design', 'read_part', 'check_layout', 'screenshot', 'apply_edit', 'undo_last_version']);
  const specs = toolSpecs(tools);
  expect(specs.map((s) => s.name)).toEqual(tools.map((t) => t.name));
  for (const s of specs) expect(s.description.length).toBeGreaterThan(10);
});
