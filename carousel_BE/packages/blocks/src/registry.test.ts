import { describe, expect, test } from 'vitest';
import { blockDescriptionsForPrompt, getBlock, validateBlockData } from './registry.ts';
import { brandToFill } from './common.ts';
import { PALETTES } from './palettes.ts';
import { brand, env } from './testkit.ts';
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

test('every design of every block grows with the page when it fills, and is unchanged when it does not', () => {
  for (const name of BLOCK_NAMES) {
    const def = getBlock(name);
    for (const design of def.designs) {
      const [plain, filled] = [def.render(def.sample, design, env()), def.render(def.sample, design, env({ fill: true }))];
      expect(filled, `${name}/${design}`).toMatch(/^<div style="[^"]*flex:1/);
      expect(filled, `${name}/${design}`).not.toBe(plain);
    }
  }
});

test('a filling block with few words has text one step up the type scale; a wordy one keeps its sizes', () => {
  expect(brandToFill(brand, { items: [{ id: 'a', title: 'Test', text: 'Write it first' }] }).typeScale).toMatchObject({ body: brand.typeScale.lead, h3: brand.typeScale.h2 });
  expect(brandToFill(brand, { text: 'x'.repeat(200) })).toBe(brand);
});
