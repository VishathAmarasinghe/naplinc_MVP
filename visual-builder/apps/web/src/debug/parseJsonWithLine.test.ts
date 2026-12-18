import { describe, expect, test } from 'vitest';
import { parseJsonWithLine } from './parseJsonWithLine.ts';

describe('parseJsonWithLine', () => {
  test('valid JSON gives the value', () => {
    expect(parseJsonWithLine('{ "a": [1, 2.5e3, true, null, "x\\"y"] }')).toEqual({ ok: true, value: { a: [1, 2500, true, null, 'x"y'] } });
  });

  test('parseJsonWithLine reports the line number', () => {
    expect(parseJsonWithLine('{\n  "a": 1,\n  "b": 2,\n}')).toEqual({ ok: false, message: 'Line 4: Unexpected token }' });
  });

  test('a missing quote, a missing comma and a cut-off document', () => {
    expect(parseJsonWithLine('{\n  a: 1\n}')).toEqual({ ok: false, message: 'Line 2: Unexpected token a' });
    expect(parseJsonWithLine('{\n  "a": 1\n  "b": 2\n}')).toEqual({ ok: false, message: 'Line 3: Unexpected token "' });
    expect(parseJsonWithLine('{\n  "a": [1,')).toEqual({ ok: false, message: 'Line 2: Unexpected end of JSON' });
    expect(parseJsonWithLine('')).toEqual({ ok: false, message: 'Line 1: Unexpected end of JSON' });
  });
});
