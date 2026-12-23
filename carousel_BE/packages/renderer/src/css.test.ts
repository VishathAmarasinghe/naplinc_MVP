import { describe, expect, test } from 'vitest';
import { resolveValue, styleToCss, tokensCss } from './css.ts';
import { escapeAttr, escapeHtml } from './escape.ts';

describe('css helpers', () => {
  test('resolveValue turns $tokens into var()', () => {
    expect(resolveValue('1px solid $accent')).toBe('1px solid var(--accent)');
    expect(resolveValue('linear-gradient(155deg, $bg, $bg-dark)')).toBe('linear-gradient(155deg, var(--bg), var(--bg-dark))');
    expect(resolveValue('#FFC94A')).toBe('#FFC94A');
  });

  test('styleToCss joins declarations and resolves tokens', () => {
    expect(styleToCss({ 'font-size': '96px', color: '$ink' })).toBe('font-size:96px;color:var(--ink)');
    expect(styleToCss(undefined)).toBe('');
    expect(styleToCss({ color: '$ink' }, { position: 'absolute' })).toBe('position:absolute;color:var(--ink)');
  });

  test('tokensCss is sorted by name', () => {
    expect(tokensCss({ ink: '#FFFFFF', bg: '#14122B' })).toBe('--bg:#14122B;--ink:#FFFFFF');
  });

  test('escapeHtml and escapeAttr', () => {
    expect(escapeHtml('<b> & "x"')).toBe('&lt;b&gt; &amp; &quot;x&quot;');
    expect(escapeAttr(`a"b'c<&`)).toBe('a&quot;b&#39;c&lt;&amp;');
  });
});
