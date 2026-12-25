import { expect, test } from 'vitest';
import { ApplyEditArgsSchema, findOptionalFields, LlmOpSchema } from '@vb/schema';
import { sampleDesign } from '../../test/helpers.ts';
import { toOperations } from './toOperations.ts';

test('toOperations parses valueJson and reports bad JSON as invalid', () => {
  const { ops, invalid } = toOperations([
    { op: 'set', id: 'n2', path: 'style.font-size', valueJson: '"96px"' },
    { op: 'set', id: 'n2', path: 'style.color', valueJson: '{bad' },
    { op: 'setRuns', id: 'n9', runs: [{ text: 'Hi', mark: null, bold: true, italic: null, underline: null, strike: null, color: null, highlight: null }] },
    { op: 'blockItem', id: 'n3', path: 'items', action: 'remove', itemId: 'i20', itemJson: null, afterId: null },
  ], sampleDesign());
  expect(ops).toEqual([
    { op: 'set', id: 'n2', path: 'style.font-size', value: '96px' },
    { op: 'setRuns', id: 'n9', runs: [{ text: 'Hi', bold: true }] },
    { op: 'blockItem', id: 'n3', path: 'items', action: 'remove', itemId: 'i20' },
  ]);
  expect(invalid).toHaveLength(1);
  expect(invalid[0]!.reason).toMatch(/valueJson/);
});

test('LlmOp and ApplyEditArgs have no optional fields', () => {
  expect(findOptionalFields(LlmOpSchema)).toEqual([]);
  expect(findOptionalFields(ApplyEditArgsSchema)).toEqual([]);
});

test('move.y alone becomes set move {x: 0, y: -28}; with an existing move keeps its x', () => {
  const { ops, invalid } = toOperations([
    { op: 'set', id: 'n2', path: 'move.y', valueJson: '-28' },
    { op: 'set', id: 'n5', path: 'move.y', valueJson: '12' },
    { op: 'set', id: 'n5', path: 'move.x', valueJson: '"oops"' },
    { op: 'set', id: 'n404', path: 'move.x', valueJson: '5' },
    { op: 'set', id: 'n9', path: 'move.x', valueJson: '10' },
    { op: 'set', id: 'n9', path: 'move.y', valueJson: '20' },
  ], sampleDesign());
  expect(ops).toEqual([
    { op: 'set', id: 'n2', path: 'move', value: { x: 0, y: -28 } },
    { op: 'set', id: 'n5', path: 'move', value: { x: -40, y: 12 } },
    { op: 'set', id: 'n404', path: 'move', value: { x: 5, y: 0 } },
    { op: 'set', id: 'n9', path: 'move', value: { x: 10, y: 0 } },
    { op: 'set', id: 'n9', path: 'move', value: { x: 10, y: 20 } },
  ]);
  expect(invalid.map((i) => i.reason)).toEqual(['move.x must be a number of pixels']);
});

test('replaceHtml LlmOp becomes a replace op with a sanitised, converted subtree', () => {
  const d = sampleDesign();
  const { ops, invalid } = toOperations([
    { op: 'replaceHtml', id: 'n7', html: '<svg data-name="Underline" viewBox="0 0 10 2" onclick="x()"><path d="M0 1H10" stroke="var(--accent)"/><script>bad()</script></svg>' },
    { op: 'replaceHtml', id: 'n8', html: '<g data-name="Squiggle"><path d="M0 0L10 10" stroke="var(--accent)"/></g>' },
    { op: 'replaceHtml', id: 'n404', html: '<p>x</p>' },
    { op: 'replaceHtml', id: 'n6', html: '<script>only()</script>' },
  ], d);
  expect(ops).toEqual([
    { op: 'replace', id: 'n7', node: { id: 'n22', tag: 'svg', name: 'Underline', attrs: { viewBox: '0 0 10 2' }, children: [{ id: 'n23', tag: 'path', attrs: { d: 'M0 1H10', stroke: '$accent' } }] } },
    { op: 'replace', id: 'n8', node: { id: 'n24', tag: 'g', name: 'Squiggle', children: [{ id: 'n25', tag: 'path', attrs: { d: 'M0 0L10 10', stroke: '$accent' } }] } },
  ]);
  expect(invalid.map((i) => i.reason)).toEqual(['no part n404', 'the HTML has no part left after sanitising']);
  expect(JSON.stringify(ops)).not.toContain('script');
});

test('replaceHtml is refused for a part that holds text (only SVG or decorative groups)', () => {
  const { ops, invalid } = toOperations([{ op: 'replaceHtml', id: 'n2', html: '<h1>New words</h1>' }], sampleDesign());
  expect(ops).toEqual([]);
  expect(invalid[0]!.reason).toMatch(/only SVG art or decorative groups/);
});

test('the design agent cannot set a page footer note: code draws no footer on its pages; today\'s chat still can', () => {
  const design = sampleDesign();
  const pageId = design.pages[0]!.id;
  const op = { op: 'set' as const, id: pageId, path: 'footerNote', valueJson: '"Save it"' };
  const agent = toOperations([op], design, { footerNote: false });
  expect(agent.ops).toEqual([]);
  expect(agent.invalid).toEqual([{ op, reason: `${pageId} is the page, which has no value to set: change its parts` }]);
  expect(toOperations([op], design).ops).toEqual([{ op: 'setPage', pageId, footerNote: 'Save it' }]);
});
