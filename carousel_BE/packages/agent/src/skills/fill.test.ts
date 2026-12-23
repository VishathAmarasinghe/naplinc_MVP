import { describe, expect, test } from 'vitest';
import { SKILLS_DIR } from '../../test/helpers.ts';
import { createSkillLoader } from './loader.ts';
import { avoidListOf, withoutAvoid } from './fill.ts';

const body = createSkillLoader(SKILLS_DIR).load('social-post-design').body;

describe('the avoid-list (vb4 P2.5): one source, the social-post-design skill', () => {
  test('the skill is v2 and its Avoid section names the tells of generated design', () => {
    expect(createSkillLoader(SKILLS_DIR).load('social-post-design').version).toBe('2');
    const list = avoidListOf(body);
    expect(list).toContain('A near-black background with one bright accent colour');
    expect(list).toContain('Placeholder interface as decoration');
    // Only the bullets: the prompts write their own lead-in sentence.
    expect(list.split('\n').every((l) => l.startsWith('- '))).toBe(true);
    expect(list.split('\n').length).toBeGreaterThanOrEqual(8);
  });

  test('withoutAvoid drops the Avoid section and keeps the sections around it', () => {
    const rest = withoutAvoid(body);
    expect(rest).not.toContain('## Avoid');
    expect(rest).not.toContain('A near-black background');
    expect(rest).toContain('## Visual material');
    expect(rest).toContain('## The final look');
  });

  test('a skill without an Avoid section gives an empty list and stays as it is', () => {
    const text = '# A skill\n\n## Type\n- big\n';
    expect(avoidListOf(text)).toBe('');
    expect(withoutAvoid(text)).toBe(text);
  });
});
