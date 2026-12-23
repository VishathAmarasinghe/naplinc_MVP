import { describe, expect, test } from 'vitest';
import sampleJson from '../../schema/fixtures/sample-design.json' with { type: 'json' };
import type { Design, Operation } from '@vb/schema';
import { describeOp, describeSkipped } from './describe.ts';

const design = sampleJson as unknown as Design;
const page2 = design.pages[1]!.id;

describe('describeOp', () => {
  test('describeOp covers every op kind with the node name', () => {
    const cases: [Operation, RegExp][] = [
      [{ op: 'set', id: 'n2', path: 'style.font-size', value: '96px' }, /^Set Headline font-size to 96px$/],
      [{ op: 'set', id: 'n2', path: 'style.color' }, /^Removed Headline color$/],
      [{ op: 'setRuns', id: 'n2', runs: [{ text: 'New words' }] }, /^Changed Headline text to "New words"$/],
      [{ op: 'insert', parentId: 'n1', node: { id: 'n99', tag: 'p', name: 'Note', runs: [{ text: 'x' }] } as never }, /^Added Note to Page$/],
      [{ op: 'delete', id: 'n3' }, /^Deleted Steps$/],
      [{ op: 'move', id: 'n3', parentId: 'n1', afterId: 'n2' }, /^Moved Steps in Page$/],
      [{ op: 'free', id: 'n3', position: { x: 10, y: 20, w: 100, z: 1 }, spacer: null, inherited: {} }, /^Moved Steps freely to 10, 20$/],
      [{ op: 'attach', id: 'n3' }, /^Put Steps back in the layout$/],
      [{ op: 'replace', id: 'n3', node: { id: 'n3', tag: 'div' } as never }, /^Replaced Steps$/],
      [{ op: 'setToken', name: 'accent', value: '#FF0000' }, /^Set colour accent to #FF0000$/],
      [{ op: 'setTheme', theme: 'dawn', tokens: {} }, /^Switched the theme to dawn$/],
      [{ op: 'lock', id: 'n2', fields: ['runs'] }, /^Locked Headline runs$/],
      [{ op: 'unlock', id: 'n2', fields: ['runs'] }, /^Unlocked Headline runs$/],
      [{ op: 'addPage', afterId: null, page: design.pages[0]! }, /^Added a page$/],
      [{ op: 'duplicatePage', pageId: page2 }, /^Duplicated page 2$/],
      [{ op: 'deletePage', pageId: page2 }, /^Deleted page 2$/],
      [{ op: 'movePage', pageId: page2, afterId: null }, /^Moved page 2$/],
      [{ op: 'setBackground', pageId: page2, layers: [] }, /^Changed the background of page 2$/],
      [{ op: 'setPage', pageId: page2, role: 'closing' }, /^Changed the settings of page 2$/],
      [{ op: 'setFormat', kind: 'single' }, /^Changed the format to single$/],
      [{ op: 'blockItem', id: 'n3', action: 'remove', itemId: 'i20' }, /^Removed an item in Steps$/],
      [{ op: 'setClaims', claims: [] }, /^Updated the claims$/],
    ];
    for (const [op, re] of cases) expect(describeOp(op, design), op.op).toMatch(re);
  });

  test('describeSkipped explains locked, missing, invalid and conflict skips', () => {
    expect(describeSkipped({ op: { op: 'setRuns', id: 'n2', runs: [] }, reason: 'locked', message: '' }, design)).toBe('Skipped: Headline text is hand-edited (locked)');
    expect(describeSkipped({ op: { op: 'set', id: 'n2', path: 'style.color', value: '#000000' }, reason: 'locked', message: '' }, design)).toBe('Skipped: Headline color is hand-edited (locked)');
    expect(describeSkipped({ op: { op: 'delete', id: 'n5' }, reason: 'locked', message: '' }, design)).toBe('Skipped: Key has hand-edited parts (locked)');
    expect(describeSkipped({ op: { op: 'delete', id: 'n77' }, reason: 'missing', message: 'node n77 not found' }, design)).toBe('Skipped: part n77 does not exist');
    expect(describeSkipped({ op: { op: 'set', id: 'n2', path: 'style.color', value: 'red' }, reason: 'invalid', message: 'bad colour' }, design)).toBe('Skipped: Set Headline color to red (bad colour)');
    expect(describeSkipped({ op: { op: 'set', id: 'n2', path: 'style.color', value: 'red' }, reason: 'conflict', message: '' }, design)).toBe('Skipped: Headline changed meanwhile');
  });

  test('describeSkipped invalid drops "pages.0.root.children.5: " and rewrites "Invalid input"', () => {
    const op = { op: 'set' as const, id: 'n2', path: 'move', value: { y: 3 } };
    expect(describeSkipped({ op, reason: 'invalid', message: 'pages.0.root.children.5: Invalid input' }, design)).toBe('Skipped: Shifted Headline 3px down from its place (that value is not allowed here)');
    expect(describeSkipped({ op, reason: 'invalid', message: 'pages.0.root.children.1.style.color: Expected string, received number' }, design)).toBe('Skipped: Shifted Headline 3px down from its place (Expected string, received number)');
  });
});

test('describeOp: a move offset reads as a nudge, not JSON', () => {
  const d = design;
  expect(describeOp({ op: 'set', id: 'n5', path: 'move', value: { x: -24, y: 0 } }, d)).toBe('Shifted Key 24px left of its place');
  expect(describeOp({ op: 'set', id: 'n10', path: 'move', value: { x: 0, y: -43 } }, d)).toBe('Shifted Source 43px up from its place');
  expect(describeOp({ op: 'set', id: 'n9', path: 'move', value: { x: 12, y: 8 } }, d)).toBe('Shifted Label 12px right and 8px down from its place');
  expect(describeOp({ op: 'set', id: 'n9', path: 'move', value: { x: 0, y: 0 } }, d)).toBe('Put Label back in its place');
  expect(describeOp({ op: 'set', id: 'n9', path: 'move' }, d)).toBe('Put Label back in its place');
});
