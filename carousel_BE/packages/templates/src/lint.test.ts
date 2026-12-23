import { expect, test } from 'vitest';
import type { TemplateSlide } from '@vb/schema';
import { lintSlide } from './lint.ts';

const slide = (slots: TemplateSlide['slots'] = {}): TemplateSlide => ({ id: 'start', html: 'start.html', use: 'x', slots });
const page = (inner: string) => `<div data-name="Page">${inner}</div>`;

test('a slide that uses only theme colours and fonts passes', () => {
  const html = page('<h1 data-name="Headline" style="font-family:var(--font-heading);font-weight:var(--weight-heading);color:var(--ink)">Hello</h1><svg viewBox="0 0 9 9" width="9" height="9"><path d="M0 0 L9 9" fill="none" stroke="var(--accent)"></path></svg>');
  expect(lintSlide(html, slide({ Headline: { max: 10 } }))).toEqual([]);
});

test.each([
  ['a fixed text colour', '<p data-name="A" style="color:#112233">x</p>', 'fixed colour'],
  ['a fixed background', '<div data-name="A" style="background:rgba(0,0,0,0.5)"><p>x</p></div>', 'fixed colour'],
  ['a fixed drawing colour', '<svg data-name="A" viewBox="0 0 9 9"><path d="M0 0" fill="#112233"></path></svg>', 'fixed colour'],
  ['a named drawing colour', '<svg data-name="A" viewBox="0 0 9 9"><path d="M0 0" stroke="black"></path></svg>', 'must be a theme colour'],
  ['a named font', '<p data-name="A" style="font-family:Inter">x</p>', 'font-family:Inter must be'],
  ['a fixed weight', '<p data-name="A" style="font-weight:700">x</p>', 'font-weight:700 must be'],
  ['an unknown colour', '<p data-name="A" style="color:var(--brand)">x</p>', 'not a theme colour'],
  ['words in the accent colour', '<p data-name="A" style="color:var(--accent)">x</p>', 'hard to read'],
  ['markup the converter drops', '<p data-name="A" class="big">x</p>', 'is dropped'],
])('%s is reported', (_what, inner, message) => {
  expect(lintSlide(page(inner), slide()).join('\n')).toContain(message);
});

test('a slot must exist and its sample must keep its own limit', () => {
  const out = lintSlide(page('<p data-name="Title">Too long for it</p>'), slide({ Title: { max: 5 }, Body: { max: 50 } }));
  expect(out).toEqual([expect.stringContaining('15 characters'), expect.stringContaining('"Body"')]);
});
