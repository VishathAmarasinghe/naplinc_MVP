import { expect, test } from 'vitest';
import { FOOTER_NOTE_NAME, footerOf, type Design, type ElementNode } from '@vb/schema';
import { apply } from './apply.ts';
import { comparable, sample } from './testkit.ts';

/** The sample design with a code-made footer: brand, and a source line when `source` is set. */
function withFooter(source: boolean): Design {
  const d = sample();
  const root = d.pages[0]!.root;
  const kids: ElementNode[] = [{ id: 'n90', tag: 'p', role: 'brand', name: 'Brand', style: { 'font-size': '22px' }, runs: [{ text: 'Your brand' }] }];
  if (source) kids.push({ id: 'n91', tag: 'p', role: 'source', name: 'Source', style: { 'font-size': '22px', 'margin-left': 'auto', 'text-align': 'right' }, runs: [{ text: 'Source: X, 2026' }] });
  root.children = [...(root.children ?? []), { id: 'n92', tag: 'div', name: 'Footer', role: 'group', style: { position: 'absolute' }, children: kids }];
  d.nextId = Math.max(d.nextId, 93);
  return d;
}

const footer = (d: Design) => footerOf(d.pages[0]!.root)!;
const names = (d: Design) => (footer(d).children ?? []).map((n) => n.name);

test('setPage footerNote adds the note on the right of the footer and its inverse removes it exactly', () => {
  const d = withFooter(false);
  const out = apply(d, [{ op: 'setPage', pageId: d.pages[0]!.id, footerNote: 'Save this for later' }], { author: 'agent' });
  expect(out.skipped).toEqual([]);
  expect(out.design.pages[0]!.footerNote).toBe('Save this for later');
  expect(names(out.design)).toEqual(['Brand', FOOTER_NOTE_NAME]);
  const note = footer(out.design).children!.find((n) => n.name === FOOTER_NOTE_NAME) as ElementNode;
  expect(note.runs).toEqual([{ text: 'Save this for later' }]);
  expect(note.style).toMatchObject({ 'font-size': '22px', 'margin-left': 'auto' });
  const back = apply(out.design, out.inverse, { author: 'agent' });
  expect(back.design.pages[0]!.footerNote).toBeUndefined();
  expect(names(back.design)).toEqual(['Brand']);
});

test('with a source line, the note takes the right side and the source moves to a full-width line above; undo brings the same note id back', () => {
  const d = withFooter(true);
  const pageId = d.pages[0]!.id;
  const set = apply(d, [{ op: 'setPage', pageId, footerNote: 'Swipe →' }], { author: 'agent' });
  const source = footer(set.design).children!.find((n) => n.role === 'source') as ElementNode;
  expect(source.style).toMatchObject({ width: '100%', order: '-1' });
  expect(source.style!['margin-left']).toBeUndefined();
  const noteId = footer(set.design).children!.find((n) => n.name === FOOTER_NOTE_NAME)!.id;

  const cleared = apply(set.design, [{ op: 'setPage', pageId, footerNote: null }], { author: 'agent' });
  expect(names(cleared.design)).toEqual(['Brand', 'Source']);
  expect((footer(cleared.design).children!.find((n) => n.role === 'source') as ElementNode).style).toMatchObject({ 'margin-left': 'auto' });
  const undone = apply(cleared.design, cleared.inverse, { author: 'agent' });
  expect(comparable(undone.design)).toEqual(comparable(set.design));
  expect(footer(undone.design).children!.find((n) => n.name === FOOTER_NOTE_NAME)!.id).toBe(noteId);
});

test('a footer note over 32 characters is invalid', () => {
  const d = withFooter(false);
  const out = apply(d, [{ op: 'setPage', pageId: d.pages[0]!.id, footerNote: 'x'.repeat(33) }], { author: 'agent' });
  expect(out.skipped[0]?.reason).toBe('invalid');
});
