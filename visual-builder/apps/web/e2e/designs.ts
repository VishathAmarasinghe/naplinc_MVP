import { cpSync, existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type APIRequestContext } from '@playwright/test';
import { postOf } from './kit.ts';
import { WORKSPACE } from './helpers.ts';

/** Real designs for the tests that try every part: all templates, and saved posts when `E2E_REAL_POSTS` names a workspace. */

/** Copies are made from here; nothing is written there. */
const REAL = process.env.E2E_REAL_POSTS;
const REAL_COUNT = 20;

type Source = { name: string; make(request: APIRequestContext): Promise<string> };

const templates = (): Source[] => readdirSync('templates', { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(join('templates', d.name, 'info.json')))
  .map((d) => ({ name: `template ${d.name}`, make: (request) => postOf(request, d.name) }));

type Design = { format: { kind: string }; pages: { root: { children?: unknown[] } }[] };

function realPosts(kind: 'single' | 'carousel', most: number): Source[] {
  if (!REAL) return [];
  const all = readdirSync(join(REAL, 'projects')).sort().flatMap((id) => {
    const dir = join(REAL, 'projects', id);
    if (!existsSync(join(dir, 'project.json'))) return [];
    const { head } = JSON.parse(readFileSync(join(dir, 'project.json'), 'utf8')) as { head: number };
    const file = join(dir, 'versions', `${String(head).padStart(4, '0')}.json`);
    if (!existsSync(file)) return [];
    const design = JSON.parse(readFileSync(file, 'utf8')) as Design;
    return design.format.kind === kind && (design.pages[0]?.root.children?.length ?? 0) > 1 ? [{ id, dir, design }] : [];
  });
  // Spread over the whole folder, so that all kinds of posts are among them.
  const step = Math.max(1, all.length / most);
  return Array.from({ length: Math.min(most, all.length) }, (_, i) => all[Math.floor(i * step)]!).map(({ id, dir, design }) => ({
    name: `${kind === 'single' ? 'post' : 'carousel'} ${id}`,
    async make(request) {
      const res = await request.post('/api/projects', { data: { name: `Copy ${id}`.slice(0, 80), format: kind, design } });
      expect(res.status(), await res.text()).toBe(201);
      const made = ((await res.json()) as { id: string }).id;
      if (existsSync(join(dir, 'assets'))) cpSync(join(dir, 'assets'), join(WORKSPACE, 'projects', made, 'assets'), { recursive: true });
      return made;
    },
  }));
}

export const sources = (): Source[] => [...templates(), ...realPosts('single', REAL_COUNT)];
/** Carousels from before: new ones are made in the carousel maker. */
export const oldCarousels = (): Source[] => realPosts('carousel', 6);
