import { describe, expect, test } from 'vitest';
import type { Design } from '@vb/schema';
import { apply } from './apply.ts';
import { isLocked, touchedField } from './locks.ts';
import { find, sample } from './testkit.ts';

const agent = { author: 'agent' } as const;
const withLock = (id: string, locked: string[]): Design => {
  const d = sample();
  find(d, id).locked = locked;
  return d;
};

describe('locks', () => {
  test('agent op on a locked field is skipped locked', () => {
    const r = apply(withLock('n2', ['runs']), [{ op: 'setRuns', id: 'n2', runs: [{ text: 'AI words' }] }], agent);
    expect(r.skipped[0]!.reason).toBe('locked');
    expect(r.applied).toEqual([]);
  });

  test('lock "style" blocks agent set "style.color"; lock "style.color" blocks agent set "style"', () => {
    expect(apply(withLock('n2', ['style']), [{ op: 'set', id: 'n2', path: 'style.color', value: '$ink' }], agent).skipped[0]!.reason).toBe('locked');
    expect(isLocked(find(withLock('n2', ['style.color']), 'n2'), 'style')).toBe(true);
    expect(isLocked(find(withLock('n2', ['style.color']), 'n2'), 'style.font-size')).toBe(false);
    expect(isLocked(find(withLock('n2', ['style']), 'n2'), 'styles')).toBe(false);
  });

  test('agent replace or delete of a subtree containing any lock is skipped locked', () => {
    const d = withLock('n6', ['color']);
    expect(apply(d, [{ op: 'delete', id: 'n5' }], agent).skipped[0]!.reason).toBe('locked');
    expect(apply(d, [{ op: 'replace', id: 'n5', node: { id: 'n5', tag: 'div', children: [] } }], agent).skipped[0]!.reason).toBe('locked');
    expect(apply(d, [{ op: 'delete', id: 'n10' }], agent).skipped).toEqual([]);
  });

  test('agent setToken on a token in lockedTokens is skipped locked', () => {
    const d = sample();
    d.lockedTokens = ['accent'];
    expect(apply(d, [{ op: 'setToken', name: 'accent', value: '#00AA88' }], agent).skipped[0]!.reason).toBe('locked');
    expect(apply(d, [{ op: 'setToken', name: 'bg', value: '#000000' }], agent).skipped).toEqual([]);
  });

  test('agent blockItem on a locked list is skipped locked', () => {
    const d = withLock('n3', ['data.items']);
    expect(apply(d, [{ op: 'blockItem', id: 'n3', action: 'remove', itemId: 'i20' }], agent).skipped[0]!.reason).toBe('locked');
  });

  test('user ops ignore locks', () => {
    const r = apply(withLock('n2', ['runs', 'style']), [
      { op: 'setRuns', id: 'n2', runs: [{ text: 'Mine' }] },
      { op: 'set', id: 'n2', path: 'style.color', value: '$ink' },
    ], { author: 'user' });
    expect(r.skipped).toEqual([]);
  });

  test('all ways of moving a part are one lock', () => {
    const byHand = apply(sample(), [{ op: 'set', id: 'n2', path: 'move', value: { x: 10, y: 0 } }], { author: 'user' }).design;
    expect(find(byHand, 'n2').locked).toEqual(['position']);
    for (const [path, value] of [['style.left', '0px'], ['style.margin-top', '9px'], ['style.transform', 'translate(4px, 0px)'], ['move', { x: 0, y: 0 }]] as const) {
      expect(apply(byHand, [{ op: 'set', id: 'n2', path, value }], agent).skipped[0]?.reason).toBe('locked');
    }
    expect(apply(byHand, [{ op: 'set', id: 'n2', path: 'style.color', value: '$ink' }], agent).skipped).toEqual([]);
    // A lock an older version wrote still counts.
    expect(isLocked(find(withLock('n2', ['style.left']), 'n2'), 'move')).toBe(true);
  });

  test('touchedField maps ops to fields', () => {
    expect(touchedField({ op: 'set', id: 'n2', path: 'style.color', value: '$ink' })).toBe('style.color');
    expect(touchedField({ op: 'setRuns', id: 'n2', runs: [] })).toBe('runs');
    expect(touchedField({ op: 'move', id: 'n2', parentId: 'n1', afterId: null })).toBe('position');
    expect(touchedField({ op: 'attach', id: 'n2' })).toBe('position');
    expect(touchedField({ op: 'blockItem', id: 'n3', path: 'items', action: 'remove', itemId: 'i1' })).toBe('data.items');
    expect(touchedField({ op: 'setClaims', claims: [] })).toBeNull();
  });
});
