import { LINKEDIN_POST_CHAR_MAX } from '@/lib/linkedinPreviewSpec';

/** The first line of the text, as the name of the post. */
export function postTitle(text: string): string {
  return text.split(/\r?\n/).find((line) => line.trim())?.trim() || 'Untitled post';
}

/** Why the post cannot be marked as Approved yet. The server checks the same. */
export function readyProblem(text: string, mediaCount: number): string | null {
  if (!text.trim() && !mediaCount) return 'The post is empty. Add text or media first.';
  if (text.length > LINKEDIN_POST_CHAR_MAX) {
    return 'The text is longer than 3,000 characters. Shorten it first.';
  }
  return null;
}

const DATE_TIME = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

/** "26 Dec, 10:14", in the reader's language and time zone. */
export function formatDateTime(iso: string): string {
  return DATE_TIME.format(new Date(iso));
}
