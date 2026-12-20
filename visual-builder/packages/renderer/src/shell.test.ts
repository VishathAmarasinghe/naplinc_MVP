import { describe, expect, test } from 'vitest';
import { fontFaceCss, renderShell } from './shell.ts';
import { brand, sample, testCtx } from './testkit.ts';

describe('document shell', () => {
  test('fontFaceCss emits one face per family-weight with fontsource file names', () => {
    const css = fontFaceCss(brand, '/files');
    expect(css).toContain("url('/files/fonts/outfit/outfit-latin-700-normal.woff2')");
    expect(css).toContain("url('/files/fonts/jetbrains-mono/jetbrains-mono-latin-400-normal.woff2')");
    expect(css).toContain('font-display:block');
    // Outfit appears in heading (600,700,800: the v3 headline weight) and body (400,500): five faces, none repeated.
    expect(css.match(/font-family:'Outfit'/g)).toHaveLength(5);
    expect(css).toContain("url('/files/fonts/outfit/outfit-latin-800-normal.woff2')");
    expect(css.match(/font-family:'JetBrains Mono'/g)).toHaveLength(2);
  });

  test('renderShell is deterministic and sets 1080x1350 page box', () => {
    const d = sample();
    const args = { ctx: testCtx(), tokens: d.tokens, pageId: 'p1', toneVars: '', backgroundHtml: '<div data-vb-bg="0"></div>', bodyHtml: '<h1>x</h1>' };
    const a = renderShell(args);
    expect(renderShell(args)).toBe(a);
    expect(a.startsWith('<!doctype html><html><head><meta charset="utf-8"><style>')).toBe(true);
    expect(a).toContain('<div data-vb-page="p1" style="position:relative;width:1080px;height:1350px;overflow:hidden;--accent:#FFC94A;');
    expect(a).toContain('<div data-vb-bg="0"></div><h1>x</h1></div></body></html>');
    expect(a).toContain('*{box-sizing:border-box;margin:0;padding:0}');
    expect(a).toContain(`font-size:${brand.typeScale.body}px`);
  });

  test('toneVars are appended after tokens', () => {
    const d = sample();
    const html = renderShell({ ctx: testCtx(), tokens: d.tokens, pageId: 'p1', toneVars: '--ink:#17182B', backgroundHtml: '', bodyHtml: '' });
    expect(html).toMatch(/--panel:#232046;--ink:#17182B">/);
  });
});
