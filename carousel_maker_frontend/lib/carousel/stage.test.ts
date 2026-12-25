import { describe, expect, test } from 'vitest';
import type { RunInfo } from './api';
import { newTurn, type Turn } from './chat/turn';
import { picturesOf, stageOf } from './stage';

const run = (over: Partial<RunInfo> = {}): RunInfo => ({ runId: 'r1', status: 'running', updatedAt: '', ...over });
const waits = (kind: 'question' | 'approve_copy' | 'pick_concept') => run({ status: 'interrupted', interrupt: { kind, data: {} } });
const lane = (key: string, items: Turn['lanes'][string]['items'] = []) => ({ [key]: { key, title: '', items, done: false } });
const at = (over: Partial<Parameters<typeof stageOf>[0]>) => stageOf({ run: null, stopped: null, turn: null, fresh: true, known: true, ...over });
const drawing = { conceptId: 'c1', slides: [], pictures: {} };

describe('where a carousel is on its way', () => {
  test('each step, as a reload finds it', () => {
    expect(at({})).toBe('start');
    expect(at({ turn: newTurn() })).toBe('writing');
    expect(at({ run: waits('question') })).toBe('writing');
    expect(at({ run: waits('approve_copy') })).toBe('words');
    expect(at({ run: run(), turn: { ...newTurn(), lanes: lane('directions') } })).toBe('looks');
    expect(at({ run: waits('pick_concept') })).toBe('looks');
    expect(at({ run: run({ drawing }) })).toBe('drawing');
    expect(at({ stopped: run({ status: 'stopped', drawing }) })).toBe('drawing');
    expect(at({ stopped: run({ status: 'stopped' }) })).toBe('stopped');
  });
  test('until the server has answered, no step is shown', () => {
    expect(at({ known: false })).toBe('opening');
    expect(at({ known: false, fresh: false })).toBe('edit');
  });
  test('a finished carousel is edited, also while the chat works at it', () => {
    expect(at({ fresh: false })).toBe('edit');
    expect(at({ fresh: false, turn: newTurn() })).toBe('edit');
  });
  test('the newest picture of each slide of one look', () => {
    const v = (slideId: string, version: number, branch = 'c1') => ({ kind: 'version' as const, slideId, branch, version, picture: `${slideId}-${version}`, blocked: 0 });
    const turn = { ...newTurn(), lanes: { ...lane('c1', [v('p1', 1), v('p2', 1), v('p1', 2)]), ...lane('c1/p3', [v('p3', 1)]), ...lane('c2', [v('p1', 9, 'c2')]) } };
    expect(picturesOf(turn, 'c1')).toEqual({ p1: 'p1-2', p2: 'p2-1', p3: 'p3-1' });
  });
});
