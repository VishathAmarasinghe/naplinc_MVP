import { expect, test } from 'vitest';
import { getBlock } from '@vb/blocks';
import { ALL_BLOCK_NAMES } from '@vb/schema';
import { blockName, colorName, plainName } from './names.ts';

test('colours, blocks and designs are called by words', () => {
  expect(colorName('bg')).toBe('Background');
  expect(colorName('$panel')).toBe('Boxes');
  expect(colorName('accent2-light')).toBe('Second accent, lighter');
  expect(colorName('my-own')).toBe('My own');
  expect(plainName('iconLeft')).toBe('Icon left');
  for (const b of ALL_BLOCK_NAMES) for (const name of [blockName(b), ...getBlock(b).designs.map(plainName)]) expect(name).toMatch(/^[A-Z][a-z0-9 ]+$/);
  expect(new Set(ALL_BLOCK_NAMES.map(blockName)).size).toBe(ALL_BLOCK_NAMES.length);
});
