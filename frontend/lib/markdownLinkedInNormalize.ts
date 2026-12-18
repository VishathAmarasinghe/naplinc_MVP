import { toLinkedInBoldUnicode, toLinkedInItalicUnicode } from './linkedinUnicodeFormat';

/**
 * Maps model markdown-style emphasis to Unicode “bold / italic” used in this app for LinkedIn-style posts.
 * Only complete marker pairs are converted so streaming can show raw `**` until the closing pair arrives.
 */
export function markdownEmphasisToLinkedInUnicode(raw: string): string {
  let s = raw;

  // Triple-asterisk emphasis (treat as bold for feed styling; combined Unicode styles are not supported).
  s = s.replace(/\*\*\*([^*\n]+?)\*\*\*/g, (_, inner: string) => toLinkedInBoldUnicode(inner.trim()));

  const boldStar = /\*\*((?:[^*]|\*(?!\*))+?)\*\*/g;
  const boldUnder = /__([^_\n]+?)__/g;

  let prev = '';
  while (prev !== s) {
    prev = s;
    s = s.replace(boldStar, (_, inner: string) => toLinkedInBoldUnicode(inner));
    s = s.replace(boldUnder, (_, inner: string) => toLinkedInBoldUnicode(inner));
  }

  s = s.replace(/(?<!\*)\*([^*\n]+?)\*(?!\*)/g, (_, inner: string) => {
    const t = inner.trim();
    if (!t) return `*${inner}*`;
    return toLinkedInItalicUnicode(t);
  });

  s = s.replace(/(?<![A-Za-z0-9])_([^_\n]+?)_(?![A-Za-z0-9])/g, (_, inner: string) =>
    toLinkedInItalicUnicode(inner)
  );

  return s;
}
