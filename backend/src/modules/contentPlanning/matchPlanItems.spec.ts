import assert from 'node:assert/strict';
import { matchPlanItems } from './matchPlanItems';

const items = [{ id: '1', title: 'A' }, { id: '2', title: 'B' }];
assert.deepEqual(matchPlanItems(items, ['A', 'B'], { matchPosition: true }), ['1', '2']);
assert.deepEqual(matchPlanItems(items, ['B', 'A'], { matchPosition: true }), ['2', '1']);
assert.deepEqual(matchPlanItems(items, ['A', 'B new'], { matchPosition: true }), ['1', '2']);
assert.deepEqual(matchPlanItems(items, ['B'], { matchPosition: true }), ['2']);
assert.deepEqual(matchPlanItems(items, ['A', 'B new'], { matchPosition: false }), ['1', null]);
assert.deepEqual(matchPlanItems([{ id: '1', title: 'A' }], ['A', 'A'], { matchPosition: true }), ['1', null]);
// Row 1 moved to place 2 and row 2 was renamed: place 1 belongs to nobody any more
assert.deepEqual(matchPlanItems(items, ['New', 'A'], { matchPosition: true }), [null, '1']);

console.log('matchPlanItems.spec: ok');
