import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { createPromptLoader } from './loader.ts';

test('prompt loader parses version header and fill throws on missing var', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'vb-prompts-'));
  await writeFile(join(dir, 'demo.md'), '<!-- version: 3 | date: 2026-12-18 | change: first -->\nHello {{name}}, page {{page}}.\n');
  const loader = createPromptLoader(dir);
  const p = loader.load('demo');
  expect(p.version).toBe('3');
  expect(p.text).toBe('Hello {{name}}, page {{page}}.\n');
  expect(loader.fill(p.text, { name: 'Ana', page: '2' })).toBe('Hello Ana, page 2.\n');
  expect(() => loader.fill(p.text, { name: 'Ana' })).toThrow(/page/);
  await writeFile(join(dir, 'bad.md'), 'no header\n');
  expect(() => loader.load('bad')).toThrow(/header/);
});
