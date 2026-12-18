import { describe, expect, test } from 'vitest';
import { CANVAS_CSP, withCsp } from './frame.ts';

describe('canvas frame', () => {
  test('CSP is the one from the global constraints', () => {
    expect(CANVAS_CSP).toBe("default-src 'none'; img-src 'self' data: blob:; font-src 'self' data:; style-src 'unsafe-inline'");
  });
  test('withCsp puts the meta tag first in head', () => {
    expect(withCsp('<!doctype html><html><head><meta charset="utf-8"></head></html>'))
      .toBe(`<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="${CANVAS_CSP}"><meta charset="utf-8"></head></html>`);
  });
});
