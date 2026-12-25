import { describe, expect, test } from 'vitest';
import { mix, type Design, type Operation } from '@vb/schema';
import { apply } from './apply.ts';
import { childIds, find, sample } from './testkit.ts';

const user = { author: 'user' } as const;
const agent = { author: 'agent' } as const;
const one = (d: Design, op: Operation, opts: Parameters<typeof apply>[2] = user) => apply(d, [op], opts);

describe('apply', () => {
  test('set style changes only that property', () => {
    const d = sample();
    const r = one(d, { op: 'set', id: 'n2', path: 'style.font-size', value: '96px' });
    expect(find(r.design, 'n2').style['font-size']).toBe('96px');
    expect(r.skipped).toEqual([]);
    expect(find(d, 'n2').style['font-size']).toBe('72px'); // input untouched
    expect(r.design.version).toBe(d.version);
  });

  test('set with value undefined removes the key', () => {
    const r = one(sample(), { op: 'set', id: 'n2', path: 'style.font-size', value: undefined });
    expect(find(r.design, 'n2').style).toBeUndefined();
    expect(r.skipped).toEqual([]);
  });

  test('set on a path not allowed for the node type is invalid', () => {
    const r = one(sample(), { op: 'set', id: 'n2', path: 'zoom', value: 2 });
    expect(r.skipped).toHaveLength(1);
    expect(r.skipped[0]!.reason).toBe('invalid');
    expect(r.applied).toEqual([]);
  });

  test('set on image zoom and block data paths', () => {
    const r = apply(sample(), [
      { op: 'set', id: 'n4', path: 'zoom', value: 2 },
      { op: 'set', id: 'n3', path: 'data.items.0.title', value: 'Listen' },
      { op: 'set', id: 'n6', path: 'size', value: 64 },
    ], user);
    expect(r.skipped).toEqual([]);
    expect(find(r.design, 'n4').zoom).toBe(2);
    expect(find(r.design, 'n3').data.items[0].title).toBe('Listen');
    expect(find(r.design, 'n6').size).toBe(64);
  });

  test('user set auto-locks the path; user setRuns locks runs', () => {
    const r = apply(sample(), [
      { op: 'set', id: 'n2', path: 'style.color', value: '$accent' },
      { op: 'setRuns', id: 'n16', runs: [{ text: 'Hello' }] },
    ], user);
    expect(find(r.design, 'n2').locked).toEqual(['style.color']);
    expect(find(r.design, 'n16').locked).toEqual(['runs']);
  });

  test('agent set does not lock', () => {
    const r = one(sample(), { op: 'set', id: 'n2', path: 'style.color', value: '$accent' }, agent);
    expect(find(r.design, 'n2').locked).toBeUndefined();
  });

  test("setRuns resets that node's claim to unchecked", () => {
    const r = one(sample(), { op: 'setRuns', id: 'n17', runs: [{ text: '40% faster' }] });
    expect(r.design.claims.find((c) => c.nodeId === 'n17')!.status).toBe('unchecked');
    expect(r.design.claims.find((c) => c.nodeId === 'n2')!.status).toBe('unchecked');
  });

  test('insert with afterId null puts the node first; duplicate id is invalid', () => {
    const node = { id: 'n30', tag: 'p', runs: [{ text: 'first' }] };
    const r = one(sample(), { op: 'insert', parentId: 'n1', afterId: null, node });
    expect(childIds(r.design, 'n1')[0]).toBe('n30');
    const dup = one(sample(), { op: 'insert', parentId: 'n1', node: { ...node, id: 'n2' } });
    expect(dup.skipped[0]!.reason).toBe('invalid');
    expect(dup.skipped[0]!.message).toContain('n2');
  });

  test('insert by afterId, by index and at the end', () => {
    const p = (id: string) => ({ id, tag: 'p', runs: [{ text: id }] });
    const r = apply(sample(), [
      { op: 'insert', parentId: 'n1', afterId: 'n2', node: p('n30') },
      { op: 'insert', parentId: 'n1', index: 0, node: p('n31') },
      { op: 'insert', parentId: 'n1', node: p('n32') },
    ], user);
    expect(r.skipped).toEqual([]);
    expect(childIds(r.design, 'n1')).toEqual(['n31', 'n2', 'n30', 'n3', 'n4', 'n5', 'n7', 'n10', 'n32']);
  });

  test('insert into a missing parent is missing', () => {
    const r = one(sample(), { op: 'insert', parentId: 'n99', node: { id: 'n30', tag: 'p', runs: [] } });
    expect(r.skipped[0]!.reason).toBe('missing');
  });

  test('insert raises nextId past inserted ids', () => {
    const r = one(sample(), { op: 'insert', parentId: 'n1', node: { id: 'n90', tag: 'div', children: [{ id: 'n95', tag: 'p', runs: [] }] } });
    expect(r.skipped).toEqual([]);
    expect(r.design.nextId).toBe(96);
  });

  test('delete removes subtree, its claims and spacers pointing into it', () => {
    const r = one(sample(), { op: 'delete', id: 'n14' });
    expect(r.skipped).toEqual([]);
    expect(childIds(r.design, 'n12')).toEqual(['n13', 'n16']);
    expect(r.design.claims.map((c) => c.nodeId)).toEqual(['n2']);
  });

  test('delete of a page root is invalid', () => {
    expect(one(sample(), { op: 'delete', id: 'n1' }).skipped[0]!.reason).toBe('invalid');
  });

  test('move reorders within a parent and into another parent', () => {
    const r = apply(sample(), [
      { op: 'move', id: 'n4', parentId: 'n1', afterId: null },
      { op: 'move', id: 'n10', parentId: 'n5', afterId: 'n6' },
    ], user);
    expect(r.skipped).toEqual([]);
    expect(childIds(r.design, 'n1')).toEqual(['n4', 'n2', 'n3', 'n5', 'n7']);
    expect(childIds(r.design, 'n5')).toEqual(['n6', 'n10', 'n9']);
  });

  test('move into own subtree is invalid', () => {
    expect(one(sample(), { op: 'move', id: 'n5', parentId: 'n5', afterId: null }).skipped[0]!.reason).toBe('invalid');
    expect(one(sample(), { op: 'move', id: 'n1', parentId: 'n5', afterId: null }).skipped[0]!.reason).toBe('invalid');
  });

  test('op on a node deleted earlier in the same batch is skipped missing', () => {
    const r = apply(sample(), [
      { op: 'delete', id: 'n5' },
      { op: 'set', id: 'n6', path: 'size', value: 10 },
    ], agent);
    expect(r.applied).toHaveLength(1);
    expect(r.skipped).toHaveLength(1);
    expect(r.skipped[0]!.reason).toBe('missing');
  });

  test('free replaces node with spacer of the given size and moves it to the page root with home', () => {
    const r = one(sample(), {
      op: 'free', id: 'n5', position: { x: 100, y: 900, w: 400, z: 2 }, spacer: { w: 952, h: 96 },
      inherited: { color: '#FFFFFF', gap: '99px' },
    });
    expect(r.skipped).toEqual([]);
    const ids = childIds(r.design, 'n1');
    expect(ids[ids.length - 1]).toBe('n5');
    const spacerId = ids[3]!;
    expect(find(r.design, spacerId)).toEqual({ id: spacerId, type: 'spacer', forId: 'n5', w: 952, h: 96 });
    const n5 = find(r.design, 'n5');
    expect(n5.position).toEqual({ x: 100, y: 900, w: 400, z: 2, home: { parentId: 'n1', afterId: 'n4' } });
    expect(n5.style).toEqual({ display: 'flex', gap: '16px', color: '#FFFFFF' }); // inherited only where missing
  });

  test('free drops the place in the part\'s own style, and its inverse brings it back', () => {
    const d = one(sample(), { op: 'set', id: 'n5', path: 'style.left', value: '40px' }).design;
    const r = one(d, { op: 'free', id: 'n5', position: { x: 100, y: 900, w: 400, z: 2 }, spacer: null, inherited: {} });
    expect(find(r.design, 'n5').style).toEqual({ display: 'flex', gap: '16px' });
    const back = apply(r.design, r.inverse, { author: 'user', autoLock: false });
    expect(back.skipped).toEqual([]);
    expect(find(back.design, 'n5').style).toEqual({ display: 'flex', gap: '16px', left: '40px' });
  });

  test('free of an already free node is invalid', () => {
    const r = one(sample(), { op: 'free', id: 'n14', position: { x: 0, y: 0, w: 10, z: 1 }, spacer: { w: 1, h: 1 }, inherited: {} });
    expect(r.skipped[0]!.reason).toBe('invalid');
  });

  test('attach puts the node back at its spacer and removes the spacer and position', () => {
    const r = one(sample(), { op: 'attach', id: 'n14' });
    expect(r.skipped).toEqual([]);
    expect(childIds(r.design, 'n12')).toEqual(['n13', 'n14', 'n16']);
    expect(find(r.design, 'n14').position).toBeUndefined();
  });

  test('attach without a spacer uses home; without home is missing', () => {
    const d = sample();
    const root = d.pages[1]!.root;
    root.children = root.children!.filter((c) => c.id !== 'n15');
    const r = one(d, { op: 'attach', id: 'n14' });
    expect(r.skipped).toEqual([]);
    expect(childIds(r.design, 'n12')).toEqual(['n13', 'n14', 'n16']);

    const e = structuredClone(d);
    const free = e.pages[1]!.root.children!.find((c) => c.id === 'n14')! as { position?: { home: { parentId: string } } };
    free.position!.home.parentId = 'n99';
    expect(one(e, { op: 'attach', id: 'n14' }).skipped[0]!.reason).toBe('missing');
  });

  test('setToken accent also updates accent-dark and accent-light unless deriveVariants false', () => {
    const r = one(sample(), { op: 'setToken', name: 'accent', value: '#00AA88' });
    expect(r.design.tokens['accent']).toBe('#00AA88');
    expect(r.design.tokens['accent-dark']).toBe(mix('#00AA88', '#000000', 0.25));
    expect(r.design.tokens['accent-light']).toBe(mix('#00AA88', '#FFFFFF', 0.6));
    const s = one(sample(), { op: 'setToken', name: 'accent', value: '#00AA88', deriveVariants: false });
    expect(s.design.tokens['accent-dark']).toBe('#C99A1C');
  });

  test('setToken with an unknown token name is invalid', () => {
    expect(one(sample(), { op: 'setToken', name: 'sparkle', value: '#00AA88' }).skipped[0]!.reason).toBe('invalid');
  });

  test('user setToken adds the name to lockedTokens', () => {
    expect(one(sample(), { op: 'setToken', name: 'accent', value: '#00AA88' }).design.lockedTokens).toEqual(['accent']);
    expect(one(sample(), { op: 'setToken', name: 'accent', value: '#00AA88' }, agent).design.lockedTokens).toEqual([]);
  });

  test('blockItem add beyond the block limit is invalid with the validator message', () => {
    const validateBlock = (_block: string, data: unknown) =>
      ((data as { items: unknown[] }).items.length > 2 ? 'items: at most 6' : null);
    const r = one(sample(), { op: 'blockItem', id: 'n3', action: 'add', item: { title: 'x', text: 'y', icon: 'tabler:x' } }, { author: 'user', validateBlock });
    expect(r.skipped[0]!.reason).toBe('invalid');
    expect(r.skipped[0]!.message).toBe('items: at most 6');
  });

  test('blockItem add gives a fresh id; remove and move by id', () => {
    const r = apply(sample(), [
      { op: 'blockItem', id: 'n3', action: 'add', afterId: null, item: { title: 'Plan', text: 'p', icon: 'tabler:map' } },
      { op: 'blockItem', id: 'n3', action: 'move', itemId: 'i20', afterId: 'i21' },
      { op: 'blockItem', id: 'n3', action: 'remove', itemId: 'i21' },
    ], user);
    expect(r.skipped).toEqual([]);
    const items = find(r.design, 'n3').data.items as { id: string }[];
    expect(items.map((i) => i.id)).toEqual(['i22', 'i20']);
    expect(r.design.nextId).toBe(23);
    expect((r.applied[0] as unknown as { item: { id: string } }).item.id).toBe('i22');
  });

  test('expect guard: set with expect not equal to current value is skipped conflict', () => {
    const r = one(sample(), { op: 'set', id: 'n2', path: 'style.font-size', value: '96px', expect: '56px' });
    expect(r.skipped[0]!.reason).toBe('conflict');
    const ok = one(sample(), { op: 'set', id: 'n2', path: 'style.font-size', value: '96px', expect: '72px' });
    expect(ok.skipped).toEqual([]);
  });

  test('result is validated with DesignSchema; a schema failure skips the op as invalid', () => {
    const r = apply(sample(), [
      { op: 'set', id: 'n2', path: 'style.font-size', value: '50vw' },
      { op: 'set', id: 'n2', path: 'name', value: 'x'.repeat(41) },
      { op: 'set', id: 'n2', path: 'style.color', value: '$ink' },
    ], agent);
    expect(r.skipped.map((s) => s.reason)).toEqual(['invalid', 'invalid']);
    expect(r.applied).toHaveLength(1);
    expect(find(r.design, 'n2').style).toEqual({ 'font-size': '72px', color: '$ink' });
  });

  test('malformed op is invalid', () => {
    const r = apply(sample(), [{ op: 'explode', id: 'n2' } as unknown as Operation], user);
    expect(r.skipped[0]!.reason).toBe('invalid');
  });

  test('setClaims, setBackground, setPage and setFormat', () => {
    const r = apply(sample(), [
      { op: 'setClaims', claims: [] },
      { op: 'setBackground', pageId: 'p1', layers: [{ type: 'solid', color: '$panel' }] },
      { op: 'setPage', pageId: 'p1', role: 'content', textTone: 'dark' },
    ], agent);
    expect(r.skipped).toEqual([]);
    expect(r.design.claims).toEqual([]);
    expect(r.design.pages[0]!.background).toEqual([{ type: 'solid', color: '$panel' }]);
    expect(r.design.pages[0]).toMatchObject({ role: 'content', textTone: 'dark' });
  });
});
