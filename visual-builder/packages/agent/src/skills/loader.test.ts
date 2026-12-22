import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { SKILLS_DIR } from '../../test/helpers.ts';
import { createSkillLoader } from './loader.ts';

describe('skill loader', () => {
  test('skill loader reads front matter and body; list() has the four skills; unknown name throws', () => {
    const skills = createSkillLoader(SKILLS_DIR);
    expect(skills.list().map((s) => s.name).sort()).toEqual(['art-direction', 'carousel-design', 'design-review', 'social-post-design']);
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
