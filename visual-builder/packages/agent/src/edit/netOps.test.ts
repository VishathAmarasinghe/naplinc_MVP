import { expect, test } from 'vitest';
import type { Operation } from '@vb/schema';
import { sampleDesign } from '../../test/helpers.ts';
import { netOps } from './netOps.ts';

const set = (id: string, path: string, value?: unknown): Operation => (value === undefined ? { op: 'set', id, path } : { op: 'set', id, path, value }) as Operation;

test('one op per part and field, with the last value, at its first position; a field back at its saved value is dropped', () => {
  const ops = [
    set('n2', 'style.font-size', '96px'),
    set('n5', 'move', { x: 24, y: 0 }),
    set('n2', 'style.width', '880px'),
    set('n5', 'move', { x: -40, y: 0 }), // the saved value: net nothing
    set('n2', 'style.font-size', '80px'),
  ];
  expect(netOps(sampleDesign(), ops, 2)).toEqual({ ops: [set('n2', 'style.font-size', '80px'), set('n2', 'style.width', '880px')], markAt: 1 });
});

test('setRuns and setToken collapse the same way; a value set then removed (never saved) is dropped', () => {
  const runs = (t: string): Operation => ({ op: 'setRuns', id: 'n17', runs: [{ text: t }] });
  const ops = [runs('40% faster'), set('n2', 'style.text-align', 'center'), { op: 'setToken', name: 'accent', value: '#FF0000' } as Operation, runs('41% faster'), set('n2', 'style.text-align')];
  expect(netOps(sampleDesign(), ops, null)).toEqual({ ops: [runs('41% faster'), { op: 'setToken', name: 'accent', value: '#FF0000' }], markAt: null });
});

test('parts that are inserted, deleted or have block items changed, and overlapping paths, are left as they are', () => {
  const ops: Operation[] = [
    set('n3', 'data.items', []), { op: 'blockItem', id: 'n3', path: 'items', action: 'move', itemId: 'i20', afterId: null } as unknown as Operation, set('n3', 'data.items', []),
    set('n2', 'style', { color: '$ink' }), set('n2', 'style.color', '$accent'), set('n2', 'style', { color: '$ink' }),
  ];
  expect(netOps(sampleDesign(), ops, null).ops).toEqual(ops);
});

test('markAt is null when every op from the mark on collapsed into an earlier one or was dropped', () => {
  const ops = [set('n2', 'style.font-size', '56px'), set('n2', 'style.text-align', 'center'), set('n2', 'style.text-align')];
  expect(netOps(sampleDesign(), ops, 1)).toEqual({ ops: [set('n2', 'style.font-size', '56px')], markAt: null });
});
