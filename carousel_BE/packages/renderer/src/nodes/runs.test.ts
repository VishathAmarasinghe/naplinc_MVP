import { describe, expect, test } from 'vitest';
import { renderList, renderRuns } from './runs.ts';

describe('renderRuns', () => {
  test('plain runs are wrapped in spans', () => {
    expect(renderRuns([{ text: 'a' }, { text: 'b' }])).toBe('<span>a</span><span>b</span>');
  });

  test('runs escape markup and turn \\n into <br>', () => {
    expect(renderRuns([{ text: '<b>"Tom" & Jerry</b>\nnext' }])).toBe('<span>&lt;b&gt;&quot;Tom&quot; &amp; Jerry&lt;/b&gt;<br>next</span>');
  });

  test('accent and primary marks', () => {
    expect(renderRuns([{ text: 'x', mark: 'accent' }])).toBe('<span data-mark="accent" style="color:var(--accent)">x</span>');
    expect(renderRuns([{ text: 'x', mark: 'primary' }])).toBe(
      '<span data-mark="primary" style="background:var(--accent);color:var(--on-accent);padding:0 0.15em;box-decoration-break:clone;-webkit-box-decoration-break:clone">x</span>',
    );
  });

  test('a run with several props is one span', () => {
    expect(renderRuns([{ text: 'x', bold: true, italic: true, color: '$ink-muted' }]))
      .toBe('<span style="font-weight:700;font-style:italic;color:var(--ink-muted)">x</span>');
  });
});

test('words can be underlined, struck through and highlighted in any colour', () => {
  expect(renderRuns([{ text: 'a', underline: true, strike: true }])).toBe('<span style="text-decoration:underline line-through">a</span>');
  expect(renderRuns([{ text: 'b', highlight: { color: '$accent2', radius: 50, spread: 40 }, color: '#112233' }]))
    .toBe('<span style="background:var(--accent2);border-radius:0.3em;padding:0.1em 0.2em;box-decoration-break:clone;-webkit-box-decoration-break:clone;color:#112233">b</span>');
  expect(renderRuns([{ text: 'c', highlight: { color: '#FFFFFF', radius: 0, spread: 0 } }])).toContain('border-radius:0;padding:0 0;');
});

test('a list: every line is an item, formats carry on over a line break, an empty line stays an item', () => {
  const html = renderList([{ text: 'one\ntw' }, { text: 'o\n', bold: true }, { text: '\nfour' }], 'number', undefined);
  expect(html.match(/<span data-vb-line style="display:list-item;list-style:decimal outside;margin-left:1.5em">/g)).toHaveLength(4);
  expect(html.replace(/ style="[^"]*"/g, '')).toBe('<span data-vb-line><span>one</span></span><span data-vb-line><span>tw</span><span>o</span></span><span data-vb-line><br></span><span data-vb-line><span>four</span></span>');
  expect(renderList([{ text: 'x' }], 'bullet', 'center')).toContain('list-style:disc inside');
});
