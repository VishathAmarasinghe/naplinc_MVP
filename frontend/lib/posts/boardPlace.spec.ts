import assert from 'node:assert/strict';
import type { Board } from '../../services/postsService';
import { cardAbove, placeAt, withCardAt } from './boardPlace.ts';

const boxes = [
  { id: 'a', top: 0, bottom: 100 },
  { id: 'b', top: 110, bottom: 210 },
  { id: 'c', top: 220, bottom: 320 },
];
assert.equal(placeAt([], 50), null, 'an empty column');
assert.equal(placeAt(boxes, 20), null, 'above the first');
assert.equal(placeAt(boxes, -20), null);
assert.equal(placeAt(boxes, 80), 'a', 'below the middle of the first');
assert.equal(placeAt(boxes, 120), 'a', 'above the middle of the second');
assert.equal(placeAt(boxes, 180), 'b');
assert.equal(placeAt(boxes, 900), 'c', 'below the last');
assert.equal(placeAt(boxes, 200, 'b'), 'a', 'the dragged card does not count');
assert.equal(placeAt([boxes[0]], 80, 'a'), null);

assert.equal(cardAbove(boxes, 'a'), null);
assert.equal(cardAbove(boxes, 'c'), 'b');

const column = (id: string, ids: string[]) => ({ id, name: id, total: ids.length + 5, cards: ids.map((one) => ({ id: one, status: { id } })) });
const board = { columns: [column('draft', ['a', 'b', 'c']), column('ready', ['x', 'y']), column('empty', [])] } as unknown as Board;
const shown = (next: Board) => next.columns.map(({ cards, total }) => `${cards.map(({ id }) => id).join('')} ${total}`);
assert.deepEqual(shown(withCardAt(board, 'a', 'draft', 'b')), ['bac 8', 'xy 7', ' 5']);
assert.deepEqual(shown(withCardAt(board, 'c', 'draft', null)), ['cab 8', 'xy 7', ' 5']);
const moved = withCardAt(board, 'b', 'ready', 'x');
assert.deepEqual(shown(moved), ['ac 7', 'xby 8', ' 5']);
assert.equal(moved.columns[1].cards[1].status.id, 'ready');
assert.equal(moved.columns[2], board.columns[2]);
assert.deepEqual(shown(withCardAt(board, 'b', 'empty', null)), ['ac 7', 'xy 7', 'b 6']);
assert.deepEqual(shown(withCardAt(board, 'b', 'ready', 'gone')), ['ac 7', 'bxy 8', ' 5'], 'on top when that card is gone');
assert.equal(withCardAt(board, 'gone', 'ready', null), board);
assert.deepEqual(shown(board), ['abc 8', 'xy 7', ' 5'], 'the board itself is not changed');

console.log('boardPlace.spec: ok');
