import { expect, test } from 'vitest';
import { CheckLayoutArgsSchema, findOptionalFields, ReadDesignArgsSchema, ReadPartArgsSchema, ScreenshotArgsSchema, UndoLastVersionArgsSchema, LoadSkillArgsSchema } from '@vb/schema';
import { agentTools, toolSpecs } from './registry.ts';

test('every tool argument schema has no optional fields', () => {
  for (const s of [ReadDesignArgsSchema, ReadPartArgsSchema, CheckLayoutArgsSchema, ScreenshotArgsSchema, UndoLastVersionArgsSchema, LoadSkillArgsSchema]) expect(findOptionalFields(s)).toEqual([]);
});

test('agentTools() returns the tools in registration order and toolSpecs keeps names and descriptions', () => {
  const tools = agentTools();
  expect(tools.map((t) => t.name)).toEqual(['read_design', 'read_part', 'check_layout', 'screenshot', 'apply_edit', 'arrange', 'add_part', 'background', 'restyle', 'brand', 'use_template', 'make_readable', 'make_picture', 'edit_slides', 'draw_slide', 'write_post_text', 'undo_last_version', 'load_skill']);
  const specs = toolSpecs(tools);
  expect(specs.map((s) => s.name)).toEqual(tools.map((t) => t.name));
  for (const s of specs) expect(s.description.length).toBeGreaterThan(10);
});
