import { expect, test, vi } from 'vitest';
import type { RunEvent } from '@vb/schema';
import { sampleDesign } from '../../test/helpers.ts';
import { callsIn, facts, LETTER, saveCopy, saveFacts, TAP_INPUT, TAP_NOTES, teamEnv, turn, write } from '../../test/team.ts';
import { handleChatMessage } from '../chat/handleMessage.ts';
import { askWrapUp } from '../graph/stop.ts';
import { finishPolish, readRunRecord, ResumeError, resumeRun, startRun, type ResumeValue } from '../graph/runs.ts';
import { engineFor, generateTool } from '../tools/generate.ts';
import { registerAgentTool, unregisterAgentTool } from '../tools/registry.ts';
import { teamGraph } from './graph.ts';
import type { TeamState } from './state.ts';
import { cut, shortArgs } from './visible.ts';

vi.setConfig({ testTimeout: 30_000 });

/** Plan phase 5: what the app shows of the agents' work, the default engine, and "Stop and keep this". */

type Of<T extends RunEvent['type']> = Extract<RunEvent, { type: T }>;
const only = <T extends RunEvent['type']>(events: RunEvent[], type: T) => events.filter((e): e is Of<T> => e.type === type);
const approve: ResumeValue = { kind: 'approve_copy', action: 'approve', version: 1, edits: [] };

test('shortArgs: short texts stay, long ones are cut, HTML is counted, lists show their names', () => {
  const long = 'x'.repeat(2000);
  const args = shortArgs({
    review: 'The tap leads.', html: '<div>hi</div>', note: long, version: 2, ok: false, empty: '', none: null,
    directions: [{ idea: 'One tap in the middle' }, { idea: 'Forty litres' }], attachParts: ['n1', 'n2'], ops: [{ op: 'set' }, { op: 'move' }],
    headline: { id: 'h1', text: 'One tap feeds three places' },
  });
  expect(args).toEqual({
    review: 'The tap leads.', html: '(13 characters of HTML)', note: cut(long), version: '2', ok: 'false',
    directions: '- One tap in the middle\n- Forty litres', attachParts: 'n1, n2', ops: '2 items', headline: 'One tap feeds three places',
  });
  expect(args.note!.length).toBeLessThan(750);
  expect(args.note).toContain('(2000 characters)');
  expect(shortArgs(null)).toEqual({});
});

test('engineFor: the two agents make single posts by default; a carousel always uses the classic steps', () => {
  expect(engineFor('single')).toBe('team');
  expect(engineFor('single', 'classic')).toBe('classic');
  expect(engineFor('carousel', 'team')).toBe('classic');
});

test('every agent step shows its thinking, its tool with short arguments, and what the tool gave back, with the draft it belongs to', async () => {
  const t = await teamEnv([turn('save_facts', facts(), 'The notes give two facts with exact quotes.'), saveCopy(), write(LETTER)]);
  try {
    const { runId } = await startRun(t.rt, { projectId: t.projectId, input: TAP_INPUT, mode: 'interactive', engine: 'team', sink: t.sink });
    const words = only(t.events, 'agent_step');
    expect(words.map((e) => [e.agent, e.tool, e.branch])).toEqual([['content', 'save_facts', undefined], ['content', 'save_copy', undefined], ['content', 'message_designer', undefined]]);
    expect(words[0]!.thinking).toBe('The notes give two facts with exact quotes.');
    expect(words[0]!.args!.facts).toContain('- One tap feeds three places');
    const results = only(t.events, 'agent_tool_result');
    expect(results.map((e) => [e.tool, e.ok, e.callId])).toEqual(words.map((e) => [e.tool, true, e.callId]));

    await resumeRun(t.rt, runId, approve, t.sink);
    const draws = only(t.events, 'agent_step').filter((e) => e.tool === 'draw_page');
    expect(draws.map((e) => e.branch).sort()).toEqual(['c1', 'c2', 'c3']);
    expect(draws[0]!.agent).toBe('design');
    expect(draws[0]!.args!.html).toMatch(/^\(\d+ characters of HTML\)$/);
    // A tool's answer is matched to its step by the call id, in the same draft.
    const drew = only(t.events, 'agent_tool_result').find((e) => e.callId === draws[0]!.callId)!;
    expect(drew).toMatchObject({ agent: 'design', tool: 'draw_page', branch: draws[0]!.branch, ok: true });
  } finally { await t.cleanup(); }
});

test('"Stop and keep this" ends the polish before its next AI call; the run saves the picked draft and lists the changed words', async () => {
  const t = await teamEnv([saveFacts(), saveCopy(), write(LETTER)]);
  let runId = '';
  const asked: boolean[] = [];
  const sink = { emit: (e: RunEvent) => { t.events.push(e); if (e.type === 'polish_started') asked.push(askWrapUp(runId)); } };
  try {
    ({ runId } = await startRun(t.rt, { projectId: t.projectId, input: TAP_INPUT, mode: 'interactive', engine: 'team', sink }));
    await expect(finishPolish(t.rt, runId)).rejects.toBeInstanceOf(ResumeError);
    expect((await resumeRun(t.rt, runId, approve, sink)).status).toBe('interrupted');
    expect((await resumeRun(t.rt, runId, { kind: 'pick_concept', action: 'pick', conceptId: 'c2' }, sink)).status).toBe('done');
    expect(asked).toEqual([true]);
    expect(callsIn(t, 'polish', 'c2')).toHaveLength(0);
    const s = (await teamGraph(t.rt).getState({ configurable: { thread_id: runId } })).values as TeamState;
    expect(s.drafts.c2!.polish).toMatchObject({ stopped: 'user', submitted: false });
    expect(s.chosenConceptId).toBe('c2');
    expect(only(t.events, 'polish_done')).toEqual([expect.objectContaining({ branch: 'c2', status: 'ready' })]);
    expect(only(t.events, 'copy_changes')).toEqual([{ type: 'copy_changes', branch: 'c2', changes: [], newFacts: [], labels: [] }]);
    expect((await readRunRecord(t.rt.store, t.projectId, runId))!.status).toBe('done');
    // The ask ended with the run: nothing is left to stop.
    expect(askWrapUp(runId)).toBe(false);
  } finally { await t.cleanup(); }
});

test('a chat message on an empty design starts the two agents by default: the words card comes up', async () => {
  registerAgentTool(generateTool);
  const empty = sampleDesign((d) => { for (const p of d.pages) (p.root as { children?: unknown[] }).children = []; d.claims = []; });
  const t = await teamEnv([saveFacts(), saveCopy(), write(LETTER)], { design: empty });
  try {
    const events: RunEvent[] = [];
    await handleChatMessage(t.rt, { projectId: t.projectId, message: TAP_NOTES, selection: null, format: 'single', runId: 'chat1' }, { emit: (e) => events.push(e) });
    expect(only(events, 'interrupt').map((e) => e.kind)).toEqual(['approve_copy']);
    expect(events.filter((e) => e.type === 'message_delta').map((e) => (e as { text: string }).text).join('')).toBe('Here are the words for the post. Change what you like, then approve them, or ask the content agent for a change.');
    expect(only(events, 'agent_step').length).toBe(3);
  } finally { unregisterAgentTool('generate'); await t.cleanup(); }
});
