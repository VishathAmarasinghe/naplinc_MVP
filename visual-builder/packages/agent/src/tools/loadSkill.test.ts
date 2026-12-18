import { afterAll, describe, expect, test } from 'vitest';
import { findOptionalFields, LoadSkillArgsSchema } from '@vb/schema';
import { closeSharedMeasurer, testEnv } from '../../test/helpers.ts';
import { RunBudget } from '../models/budget.ts';
import { Draft } from '../edit/draft.ts';
import { loadSkillTool } from './loadSkill.ts';
import type { LoopState } from './types.ts';

afterAll(closeSharedMeasurer);

describe('load_skill', () => {
  test('load_skill returns the carousel-design body; an unknown name lists the skills', async () => {
    expect(findOptionalFields(LoadSkillArgsSchema)).toEqual([]);
    const env = await testEnv();
    try {
      const design = await env.rt.store.loadDesign(env.projectId);
      const s: LoopState = {
        rt: env.rt, projectId: env.projectId, runId: 'r1', message: 'm', format: 'carousel', draft: new Draft(env.rt, env.projectId, design),
        sink: { emit: () => {} }, budget: new RunBudget(1), screenshots: 0, skipped: [], polishing: false,
      };
      expect(loadSkillTool.label({ name: 'carousel-design' }, s)).toBe('Reading the carousel-design skill');
      const ok = await loadSkillTool.run({ name: 'carousel-design' }, s);
      expect(ok.text).toBe(env.rt.skills.load('carousel-design').body);
      const bad = await loadSkillTool.run({ name: 'x' }, s);
      expect(bad.text).toBe('Unknown skill "x". Skills: carousel-design.');
    } finally {
      await env.cleanup();
    }
  });
});
