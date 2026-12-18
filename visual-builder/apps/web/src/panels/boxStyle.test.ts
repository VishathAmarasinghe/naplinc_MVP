import { describe, expect, test } from 'vitest';
import { alignOps, borderOps, directionOps, readLayout } from './boxStyle.ts';

describe('readLayout', () => {
  test('a flex column: horizontal is align-items, vertical is justify-content', () => {
    expect(readLayout({ display: 'flex', 'flex-direction': 'column', 'align-items': 'center', 'justify-content': 'flex-end' }, 'block'))
      .toEqual({ flex: true, dir: 'column', h: 'center', v: 'end' });
  });

  test('a row swaps the axes; missing values read as start', () => {
    expect(readLayout({ display: 'flex', 'justify-content': 'center' }, 'flex')).toEqual({ flex: true, dir: 'row', h: 'center', v: 'start' });
  });

  test('a block container is not flex yet', () => {
    expect(readLayout({}, 'block')).toEqual({ flex: false, dir: 'column', h: 'start', v: 'start' });
  });
});

describe('alignOps', () => {
  test('centring a flex column horizontally sets align-items', () => {
    expect(alignOps('n5', { display: 'flex', 'flex-direction': 'column' }, 'flex', 'h', 'center'))
      .toEqual([{ op: 'set', id: 'n5', path: 'style.align-items', value: 'center' }]);
  });

  test('in a row, vertical end sets align-items and horizontal end sets justify-content', () => {
    const row = { display: 'flex', 'flex-direction': 'row' };
    expect(alignOps('n5', row, 'flex', 'v', 'end')).toEqual([{ op: 'set', id: 'n5', path: 'style.align-items', value: 'flex-end' }]);
    expect(alignOps('n5', row, 'flex', 'h', 'end')).toEqual([{ op: 'set', id: 'n5', path: 'style.justify-content', value: 'flex-end' }]);
  });

  test('a block container becomes a flex column first, so its parts stay stacked', () => {
    expect(alignOps('n5', {}, 'block', 'v', 'center')).toEqual([
      { op: 'set', id: 'n5', path: 'style.display', value: 'flex' },
      { op: 'set', id: 'n5', path: 'style.flex-direction', value: 'column' },
      { op: 'set', id: 'n5', path: 'style.justify-content', value: 'center' },
    ]);
  });
});

test('directionOps switches stack and row, turning on flex when needed', () => {
  expect(directionOps('n5', { display: 'flex' }, 'flex', 'column')).toEqual([{ op: 'set', id: 'n5', path: 'style.flex-direction', value: 'column' }]);
  expect(directionOps('n5', {}, 'block', 'row')).toEqual([
    { op: 'set', id: 'n5', path: 'style.display', value: 'flex' },
    { op: 'set', id: 'n5', path: 'style.flex-direction', value: 'row' },
  ]);
});

describe('borderOps', () => {
  test('a width above 0 adds a solid style and a default colour', () => {
    expect(borderOps('n5', {}, 3)).toEqual([
      { op: 'set', id: 'n5', path: 'style.border-width', value: '3px' },
      { op: 'set', id: 'n5', path: 'style.border-style', value: 'solid' },
      { op: 'set', id: 'n5', path: 'style.border-color', value: '$ink' },
    ]);
  });

  test('an existing colour is kept; 0 removes the border', () => {
    const style = { 'border-width': '2px', 'border-style': 'solid', 'border-color': '$accent' };
    expect(borderOps('n5', style, 4)).toEqual([{ op: 'set', id: 'n5', path: 'style.border-width', value: '4px' }]);
    expect(borderOps('n5', style, 0)).toEqual([
      { op: 'set', id: 'n5', path: 'style.border-width', value: undefined },
      { op: 'set', id: 'n5', path: 'style.border-style', value: undefined },
      { op: 'set', id: 'n5', path: 'style.border-color', value: undefined },
    ]);
  });
});
