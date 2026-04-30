/**
 * LinkedIn feed posts do not support native bold/italic. Many creators use
 * Mathematical Alphanumeric Symbols so text appears styled when pasted.
 */

function toMathBoldChar(ch: string): string {
  const c = ch.codePointAt(0);
  if (c === undefined) return ch;
  if (c >= 0x41 && c <= 0x5a) return String.fromCodePoint(0x1d400 + (c - 0x41));
  if (c >= 0x61 && c <= 0x7a) return String.fromCodePoint(0x1d41a + (c - 0x61));
  if (c >= 0x30 && c <= 0x39) return String.fromCodePoint(0x1d7ce + (c - 0x30));
  return ch;
}

function toMathItalicChar(ch: string): string {
  const c = ch.codePointAt(0);
  if (c === undefined) return ch;
  if (c >= 0x41 && c <= 0x5a) return String.fromCodePoint(0x1d434 + (c - 0x41));
  if (c >= 0x61 && c <= 0x7a) return String.fromCodePoint(0x1d44e + (c - 0x61));
  return ch;
}

/** Map ASCII A–Z, a–z, 0–9 to mathematical bold; other code units unchanged. */
export function toLinkedInBoldUnicode(input: string): string {
  return [...input].map(toMathBoldChar).join('');
}

/** Map ASCII A–Z, a–z to mathematical italic; digits unchanged. */
export function toLinkedInItalicUnicode(input: string): string {
  return [...input].map(toMathItalicChar).join('');
}
