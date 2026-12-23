import { expect, test } from 'vitest';
import { splitParagraphs } from './paragraphs.ts';

test('splitParagraphs: bullets become separate paragraphs with ids p1..p4', () => {
  const text = 'We cut tickets   by a third.\n\n- Faster replies\n* Fewer   repeats\n1. One inbox';
  expect(splitParagraphs(text)).toEqual([
    { id: 'p1', text: 'We cut tickets by a third.' },
    { id: 'p2', text: '- Faster replies' },
    { id: 'p3', text: '* Fewer repeats' },
    { id: 'p4', text: '1. One inbox' },
  ]);
});

test('splitParagraphs: wrapped lines of one paragraph are joined; blank input gives none', () => {
  expect(splitParagraphs('First line\nsecond line\n\n\nNext')).toEqual([
    { id: 'p1', text: 'First line second line' },
    { id: 'p2', text: 'Next' },
  ]);
  expect(splitParagraphs('  \n\n ')).toEqual([]);
});
