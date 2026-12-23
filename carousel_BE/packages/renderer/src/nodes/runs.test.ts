import { describe, expect, test } from 'vitest';
import { renderRuns } from './runs.ts';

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
