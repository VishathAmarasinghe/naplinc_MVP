import { afterEach, expect, test, vi } from 'vitest';
import { api, type RunRecord } from '../api.ts';
import { useGeneration } from './generationStore.ts';

afterEach(() => vi.restoreAllMocks());
const card = { id: 'c1', idea: 'One key', strategy: 'metaphor', status: 'passed', thumbnail: '/t/c1.png' };
const record = (over: Partial<RunRecord>): RunRecord => ({ runId: 'r1', projectId: 'p1', status: 'running', startedAt: '', updatedAt: '', mode: 'interactive', ...over }) as RunRecord;

test('refresh picks up a run that reached the picker while this tab had no stream open (review)', async () => {
  const spy = vi.spyOn(api, 'activeRun').mockResolvedValueOnce({ run: record({}) });
  await useGeneration.getState().restore('p1');
  expect(useGeneration.getState()).toMatchObject({ runId: 'r1', designing: true, interrupt: null });
  spy.mockResolvedValueOnce({ run: record({ status: 'interrupted', interrupt: { kind: 'pick_concept', data: { concepts: [card] } } as RunRecord['interrupt'] }) });
  await useGeneration.getState().refresh();
  expect(useGeneration.getState()).toMatchObject({ designing: false, interrupt: { kind: 'pick_concept' }, ready: [{ id: 'c1' }] });
});

test('refresh clears the cards when the run is no longer active (failed after a restart)', async () => {
  const spy = vi.spyOn(api, 'activeRun').mockResolvedValueOnce({ run: record({}) });
  await useGeneration.getState().restore('p1');
  spy.mockResolvedValueOnce({ run: null });
  await useGeneration.getState().refresh();
  expect(useGeneration.getState()).toMatchObject({ runId: null, designing: false, interrupt: null, ready: [] });
});

test('a concept_ready event keeps the concept\'s direction line for the picker (vb4 P2.1)', () => {
  useGeneration.setState({ ready: [] });
  useGeneration.getState().onEvent({ type: 'concept_ready', conceptId: 'c4', idea: 'One key', thumbnail: '/t/c4.png', direction: 'type-poster · light · the statement fills the page' });
  expect(useGeneration.getState().ready).toEqual([{ id: 'c4', idea: 'One key', thumbnail: '/t/c4.png', direction: 'type-poster · light · the statement fills the page' }]);
});
