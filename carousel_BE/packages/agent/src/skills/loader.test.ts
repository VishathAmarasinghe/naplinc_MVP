import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { SKILLS_DIR } from '../../test/helpers.ts';
import { createSkillLoader } from './loader.ts';

describe('skill loader', () => {
  test('skill loader reads front matter and body; list() has the seven skills; unknown name throws', () => {
    const skills = createSkillLoader(SKILLS_DIR);
    expect(skills.list().map((s) => s.name).sort()).toEqual(['art-direction', 'carousel-design', 'design-review', 'footer-types', 'middle-types', 'social-post-design', 'title-types']);
    // Not offered to today's chat agent, which lists the on-demand skills.
    expect(skills.load('art-direction').core).toBe(true);
    expect(createSkillLoader(SKILLS_DIR, { 'social-post-design': 'art-direction' }).load('social-post-design').name).toBe('art-direction');
    const core = skills.load('social-post-design');
    expect(core).toMatchObject({ name: 'social-post-design', version: '2', core: true });
    expect(core.description.length).toBeGreaterThan(10);
    expect(core.body).not.toMatch(/^---/);
    expect(core.body).toContain('{{typeScale}}');
    expect(skills.load('design-review').core).toBe(true);
    expect(skills.load('carousel-design').core).toBe(false);
    expect(() => skills.load('nope')).toThrow('Unknown skill "nope"');
    expect(skills.load('carousel-design')).toMatchObject({ agent: null, images: [] });
  });

  test('the moodboard skills are the design agent\'s, on demand, with the pictures in their folders in name order', () => {
    const skills = createSkillLoader(SKILLS_DIR);
    const boards = Object.fromEntries(['middle-types', 'title-types', 'footer-types'].map((n) => [n, skills.load(n)]));
    for (const s of Object.values(boards)) {
      expect(s).toMatchObject({ core: false, agent: 'design-agent' });
      // What the owner asked to be said plainly: references the agent may use, change, combine or leave.
      expect(s.body).toContain('**These are references, not rules.**');
      expect(s.body).toContain('**Take the structure, not the look.**');
    }
    expect(boards['middle-types']!.images.map((i) => i.name)).toEqual(['board-1.png', 'board-2.png']);
    expect(boards['title-types']!.images.map((i) => i.name)).toEqual(['board.png']);
    expect(boards['footer-types']!.images.map((i) => i.name)).toEqual(['board.png']);
    expect(boards['middle-types']!.images[0]!.path).toBe(join(SKILLS_DIR, 'middle-types', 'board-1.png'));
  });

  test('pictures beside a skill: only the kinds a model reads, sorted; an agent of its own from the front matter', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'vb-skills-'));
    try {
      await mkdir(join(dir, 'boards'));
      await writeFile(join(dir, 'boards', 'SKILL.md'), '---\nname: boards\ndescription: d\nversion: 1\ndate: 2026-12-22\nagent: design-agent\n---\nBody');
      for (const f of ['b.PNG', 'a.webp', 'c.jpg', 'notes.txt', 'd.svg']) await writeFile(join(dir, 'boards', f), 'x');
      expect(createSkillLoader(dir).load('boards')).toMatchObject({ agent: 'design-agent', core: false, images: [{ name: 'a.webp' }, { name: 'b.PNG' }, { name: 'c.jpg' }] });
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  test('skill without a version in its front matter is rejected with the file name', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'vb-skills-'));
    try {
      await mkdir(join(dir, 'broken'));
      await writeFile(join(dir, 'broken', 'SKILL.md'), '---\nname: broken\ndescription: no version here\ndate: 2026-12-18\n---\nBody');
      expect(() => createSkillLoader(dir).list()).toThrow('skills/broken/SKILL.md: front matter needs name, description, version and date');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
