import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

const ALLOWED: Record<string, string[]> = {
  schema: [], ops: ['schema'], blocks: ['schema'], store: ['schema', 'ops'],
  renderer: ['schema', 'blocks'], converter: ['schema', 'blocks', 'renderer'],
  measure: ['schema'], checks: ['schema', 'renderer', 'blocks', 'measure'],
  assets: ['schema'], library: ['schema'],
  agent: ['schema', 'ops', 'store', 'blocks', 'renderer', 'converter', 'measure', 'checks', 'assets', 'library'],
};

const WEB_ALLOWED = ['schema', 'renderer', 'ops', 'blocks', 'measure/dom', 'checks'];

function sourceFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...sourceFiles(p));
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(p);
  }
  return out;
}

/** Every `@vb/<name>` or `@vb/<name>/<sub>` specifier imported or re-exported by a file. */
function vbImports(file: string): string[] {
  const text = readFileSync(file, 'utf8');
  const specs: string[] = [];
  const re = /(?:from\s+|import\s*\(\s*|import\s+)['"]@vb\/([^'"]+)['"]/g;
  for (const m of text.matchAll(re)) specs.push(m[1]!);
  return specs;
}

function hasImport(file: string): boolean {
  const text = readFileSync(file, 'utf8');
  return /^\s*import\s|\bimport\s*\(|\brequire\s*\(|^\s*export\s[^;]*\bfrom\s/m.test(text);
}

describe('dependency rule', () => {
  test('every package in the rule exists with a src/index.ts', () => {
    for (const p of Object.keys(ALLOWED)) {
      const src = join(ROOT, 'packages', p, 'src');
      const entry = p === 'measure' ? join(src, 'dom', 'index.ts') : join(src, 'index.ts');
      expect(existsSync(entry), `missing ${relative(ROOT, entry)}`).toBe(true);
    }
  });

  test('packages import only what the dependency rule allows', () => {
    const violations: string[] = [];
    for (const [p, allowed] of Object.entries(ALLOWED)) {
      for (const file of sourceFiles(join(ROOT, 'packages', p, 'src'))) {
        for (const spec of vbImports(file)) {
          const target = spec.split('/')[0]!;
          if (target !== p && !allowed.includes(target)) violations.push(`${relative(ROOT, file)} imports @vb/${spec}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  test('measure/dom imports nothing', () => {
    const dir = join(ROOT, 'packages', 'measure', 'src', 'dom');
    expect(existsSync(dir), 'missing packages/measure/src/dom').toBe(true);
    const offenders = sourceFiles(dir).filter(hasImport).map((f) => relative(ROOT, f));
    expect(offenders).toEqual([]);
  });

  test('apps/web imports only schema, renderer, ops, blocks, measure/dom, checks', () => {
    const dir = join(ROOT, 'apps', 'web');
    expect(existsSync(join(dir, 'package.json')), 'missing apps/web/package.json').toBe(true);
    const violations: string[] = [];
    for (const file of sourceFiles(join(dir, 'src'))) {
      for (const spec of vbImports(file)) {
        const ok = WEB_ALLOWED.some((a) => spec === a || (a !== 'measure/dom' && spec.startsWith(a + '/')));
        if (!ok) violations.push(`${relative(ROOT, file)} imports @vb/${spec}`);
      }
    }
    expect(violations).toEqual([]);
  });
});
