import { describe, expect, test } from 'vitest';
import { blockDescriptionsForPrompt, getBlock, validateBlockData } from './registry.ts';
import { PALETTES } from './palettes.ts';
import { BLOCK_NAMES } from '@vb/schema';

describe('block registry', () => {
  test('getBlock returns the definition by name', () => {
    expect(getBlock('bigStat').name).toBe('bigStat');
    expect(getBlock('bigStat').designs).toEqual(['iconLeft', 'plain']);
  });

  test('validateBlockData gives the first issue as "path: message"', () => {
    expect(validateBlockData('bigStat', { value: '123456789', label: 'x', icon: null })).toMatch(/^value: /);
    expect(validateBlockData('bigStat', { value: '38%', label: 'x', icon: null })).toBeNull();
    expect(validateBlockData('bigStat', { value: '38%', label: 'x', icon: null, extra: 1 })).toMatch(/extra/);
  });

  test('every block name in the schema has a definition', () => {
    for (const name of BLOCK_NAMES) expect(getBlock(name).name).toBe(name);
  });

  test('palettes', () => {
    expect(PALETTES.brand).toEqual(['$accent', '$accent2', '$accent-light', '$accent-dark']);
    expect(PALETTES.warm).toEqual(['#FF8A3D', '#FFC94A', '#E4572E', '#F2A65A']);
    expect(PALETTES.cool).toEqual(['#5B4BDB', '#3FA7D6', '#1F8A70', '#7C6FF0']);
    expect(PALETTES.mono).toEqual(['$ink', '$ink-muted']);
  });

  test('prompt descriptions name each registered block and its designs', () => {
    const text = blockDescriptionsForPrompt();
    expect(text).toContain('bigStat (designs: iconLeft, plain)');
    expect(text).toContain('compare (designs: bars)');
  });
});
