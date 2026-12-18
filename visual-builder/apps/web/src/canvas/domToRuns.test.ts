// @vitest-environment jsdom
import { describe, expect, test } from 'vitest';
import type { Run } from '@vb/schema';
import { renderRuns } from '@vb/renderer';
import { domToRuns } from './domToRuns.ts';

const el = (html: string) => {
  const div = document.createElement('div');
  div.innerHTML = html;
  return div;
};

describe('domToRuns', () => {
  const fixtures: Run[][] = [
    [{ text: 'One key opens' }, { text: 'all your doors', mark: 'accent' }],
    [{ text: 'Your key', bold: true }],
    [{ text: 'line one\nline two' }],
    [{ text: 'quiet ', italic: true, color: '$accent' }, { text: 'loud', mark: 'primary', bold: true }],
    [{ text: 'Red', color: '#FF0000' }, { text: ' and ' }, { text: 'gold', mark: 'accent', color: '$ink' }],
    [{ text: '<b>&amp; "quotes"</b>' }],
  ];

  test('domToRuns round-trips renderRuns output', () => {
    for (const runs of fixtures) expect(domToRuns(el(renderRuns(runs)))).toEqual(runs);
  });

  test('pasted <p><b>Hi</b> there</p> keeps only text and known formatting', () => {
    expect(domToRuns(el('<p><b>Hi</b> there</p>'))).toEqual([{ text: 'Hi', bold: true }, { text: ' there' }]);
    expect(domToRuns(el('<font face="Arial" color="red">Hi <u>there</u></font>'))).toEqual([{ text: 'Hi there' }]);
  });

  test('adjacent equal runs merge', () => {
    expect(domToRuns(el('<span>One </span><span>key</span><span data-mark="accent">a</span><span data-mark="accent">b</span>')))
      .toEqual([{ text: 'One key' }, { text: 'ab', mark: 'accent' }]);
  });

  test('br becomes \\n', () => {
    expect(domToRuns(el('<span>a<br>b</span><br><span>c</span>'))).toEqual([{ text: 'a\nb\nc' }]);
  });

  test('empty runs are dropped and no-break spaces become spaces', () => {
    expect(domToRuns(el('<span></span><span data-mark="accent"></span><span>a&nbsp;b</span>'))).toEqual([{ text: 'a b' }]);
  });

  test('b, strong and font-weight ≥ 600 are bold; i and em are italic; scripts contribute nothing', () => {
    expect(domToRuns(el('<strong>s</strong><span style="font-weight: 600">w</span><span style="font-weight:400">n</span><em>e</em><i>i</i><script>x()</script>')))
      .toEqual([{ text: 'sw', bold: true }, { text: 'n' }, { text: 'ei', italic: true }]);
  });
});
