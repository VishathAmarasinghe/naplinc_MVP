import { describe, expect, test } from 'vitest';
import { ALLOW, allowlistForPrompt, allowlistShortForPrompt, isAllowedStyle } from './allowlist.ts';

describe('allow-list', () => {
  test.each([
    ['display', 'flex', true], ['display', 'contents', false], ['position', 'fixed', false],
    ['width', '50vw', false], ['color', 'var(--accent)', true], ['color', '$accent', true], ['color', '#FFF', false],
    ['color', 'transparent', true], ['background-image', 'url(x.png)', false],
    ['background-image', 'linear-gradient(90deg, $bg, #000000)', true],
    ['clip-path', 'circle(50%)', true], ['clip-path', 'url(#c)', false], ['filter', 'blur(1px)', false],
  ] as const)('%s: %s -> %s', (prop, value, ok) => {
    expect(isAllowedStyle(prop, value).ok).toBe(ok);
  });

  test('a rejected property names the property in the reason', () => {
    const r = isAllowedStyle('filter', 'blur(1px)');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toContain('filter');
  });

  test('values with javascript: or expression( are rejected', () => {
    expect(isAllowedStyle('background', 'javascript:alert(1)').ok).toBe(false);
    expect(isAllowedStyle('width', 'expression(1)').ok).toBe(false);
  });

  test('lengths allow px, %, em, unitless line-height and 0', () => {
    expect(isAllowedStyle('padding', '0 24px 1.5em 10%').ok).toBe(true);
    expect(isAllowedStyle('line-height', '1.35').ok).toBe(true);
    expect(isAllowedStyle('margin', '0').ok).toBe(true);
    expect(isAllowedStyle('font-size', '2rem').ok).toBe(false);
  });

  test('categories are layout, text and surface', () => {
    expect(ALLOW.cssProps['gap']).toBe('layout');
    expect(ALLOW.cssProps['color']).toBe('text');
    expect(ALLOW.cssProps['border-radius']).toBe('surface');
    expect(ALLOW.htmlTags).toContain('h1');
    expect(ALLOW.svgTags).toContain('linearGradient');
  });

  test('allowlistForPrompt lists tags and properties as markdown', () => {
    const md = allowlistForPrompt();
    expect(md).toContain('linearGradient');
    expect(md).toContain('flex-direction');
    expect(md).toContain('data-name');
  });
});

test('the short allow-list is four lines and names every tag and property; text-wrap: balance is allowed', () => {
  const md = allowlistShortForPrompt();
  expect(md.split('\n')).toHaveLength(4);
  for (const t of ALLOW.htmlTags) expect(md).toContain(t);
  for (const p of Object.keys(ALLOW.cssProps)) expect(md).toContain(p);
  expect(md.length).toBeLessThan(2000);
  expect(isAllowedStyle('text-wrap', 'balance')).toEqual({ ok: true });
});

