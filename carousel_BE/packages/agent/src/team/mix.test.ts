import { expect, test, vi } from 'vitest';
import type { StyleSheet } from '@vb/schema';
import { callsIn, LETTER, said, saveFacts, saveStory, scriptRoute, TAP_INPUT, teamEnv, write, type TeamEnv } from '../../test/team.ts';
import { resumeRun, startRun } from '../graph/runs.ts';
import { teamGraph } from './graph.ts';
import type { TeamState } from './state.ts';

vi.setConfig({ testTimeout: 30_000 });

/** The cover of one look with the slides of another (docs/carousel-plan.md 3.3). */

const styleOf = async (t: TeamEnv) => JSON.parse((await t.rt.store.readProjectFile(t.projectId, 'source/style.json'))!.toString('utf8')) as StyleSheet;

test('"the cover of 1, the slides of 3": look 3 leads, its cover is drawn again from the other one, once', async () => {
  const t = await teamEnv([saveFacts(), saveStory(), write(LETTER)], {});
  try {
    const { runId } = await startRun(t.rt, { projectId: t.projectId, input: TAP_INPUT, mode: 'interactive', sink: t.sink });
    await resumeRun(t.rt, runId, { kind: 'approve_copy', action: 'approve', version: 1, edits: [] }, t.sink);
    await expect(resumeRun(t.rt, runId, { kind: 'pick_concept', action: 'mix', conceptId: 'c3', coverOf: 'c9' }, t.sink)).rejects.toMatchObject({ status: 400, body: { error: 'concept_not_ready' } });
    const { status } = await resumeRun(t.rt, runId, { kind: 'pick_concept', action: 'mix', conceptId: 'c3', coverOf: 'c1' }, t.sink);
    expect(status, JSON.stringify(t.events.filter((e) => e.type === 'error'))).toBe('done');
    const calls = callsIn(t, 'slide', 'p1');
    expect(said(calls[0]!)).toContain('The user wants the cover of look c1 with the slides of this look, c3');
    const s = (await teamGraph(t.rt).getState({ configurable: { thread_id: runId } })).values as TeamState;
    expect(s.slides['c3/p1']).toMatchObject({ tries: 1, failure: '' });
    expect(s.drafts.c3!.used.p1).toBe(s.slides['c3/p1']!.current);
    expect((await styleOf(t)).origin).toMatchObject({ way: 'combined', coverFrom: 'c1' });
    expect((await t.rt.store.loadDesign(t.projectId)).pages).toHaveLength(4);
  } finally { await t.cleanup(); }
});

test('a cover that cannot be redrawn: the look keeps its own, and the user hears it', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  const t = await teamEnv([saveFacts(), saveStory(), write(LETTER)], { scripts: scriptRoute({ 'slide:p1': [new Error('model exploded'), new Error('model exploded')] }) });
  try {
    const { runId } = await startRun(t.rt, { projectId: t.projectId, input: TAP_INPUT, mode: 'interactive', sink: t.sink });
    await resumeRun(t.rt, runId, { kind: 'approve_copy', action: 'approve', version: 1, edits: [] }, t.sink);
    expect((await resumeRun(t.rt, runId, { kind: 'pick_concept', action: 'mix', conceptId: 'c3', coverOf: 'c1' }, t.sink)).status).toBe('done');
    expect(JSON.stringify(t.events)).toContain('The carousel keeps its own cover');
    const s = (await teamGraph(t.rt).getState({ configurable: { thread_id: runId } })).values as TeamState;
    expect(s.drafts.c3).toMatchObject({ plain: [], used: { p1: 1 } });
  } finally { error.mockRestore(); await t.cleanup(); }
});
